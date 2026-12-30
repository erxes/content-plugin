import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, asc, eq, ilike, or } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import {
  ACCESS_POLICIES,
  PORTAL_ACCESS,
  POST_LIST_PAGING,
  POST_STATUSES,
  POST_URL_FIELDS,
  REACTIONS,
  WEBSITE_KINDS,
} from '#/db/enums.ts';
import { Attachment, Watermark } from '#/db/schema/shapes.ts';
import { menus } from '#/db/schema/pages.ts';
import { websites } from '#/db/schema/websites.ts';
import { withOrg } from '#/db/client.ts';
import { logger } from '#/logger.ts';
import { callsCore, reads, writes } from '#/orpc.ts';
import { canOpen, openWebsite, type Website } from '../access.ts';
import { recordActivity } from '../activity-log/record.ts';
import { Id, Language, Name } from '../inputs.ts';
import { columnsOf, Removed } from '../outputs.ts';
import { rehomeContent } from '../translations/rehome.ts';
import { publishWebsiteChanged, publishWebsiteCreated } from './activity.ts';
import {
  assertPortalFree,
  leavePortal,
  PortalChoice,
  setWebsitePortal,
  signInProcedures,
} from './sign-in.ts';

const columns = columnsOf(websites);

// `origins` and `portalShared` are retired columns: no answer carries them.
export const WebsiteRow = createSelectSchema(websites, {
  watermark: Watermark.nullable(),
  languagePaths: z.record(z.string(), z.string()),
}).omit({
  orgId: true,
  origins: true,
  portalShared: true,
});

/** Turning the watermark on stamps when, so only posts published from then on get it. */
const withWatermarkSince = <T extends { watermark?: Watermark | null }>(
  input: T,
  current?: Pick<Website, 'watermark'>,
) => {
  if (input.watermark === undefined) return input;

  if (!input.watermark) return { ...input, watermarkSince: null };

  return current?.watermark ? input : { ...input, watermarkSince: new Date() };
};

/** `posts`, `/posts/`, ` blog ` → `/posts`, `/blog`. */
/** A category's address on the website, with `{id}` or `{slug}` for the category's. */
const CategoryUrl = z
  .string()
  .trim()
  .max(500)
  .regex(/^\//u, 'Start it with /')
  .refine((url) => /\{(?:id|slug)\}/u.test(url), 'Put {id} or {slug} where the category goes');

const PostUrlPrefix = z
  .string()
  .trim()
  .max(200)
  .transform((value) => `/${value.replaceAll(/^\/+|\/+$/gu, '')}`)
  .transform((value) => (value === '/' ? '/posts' : value));

/**
 * Each language's name in post addresses where it isn't its code (`zh_cn` → `cn`); one left empty
 * uses the code.
 */
const LanguagePaths = z
  .record(
    Language,
    z
      .string()
      .trim()
      .max(20)
      .regex(/^[\w-]*$/u, 'Use letters, digits, - or _'),
  )
  .transform((paths) => Object.fromEntries(Object.entries(paths).filter(([, path]) => path)));

const WebsiteFields = z.object({
  name: Name,
  /** `news` adds the review step, banners, the watermark, the dateline and the full reports. */
  kind: z.enum(WEBSITE_KINDS),
  description: z.string().max(5000),
  domain: z.string().trim().max(500),
  publicUrl: z.string().trim().max(2000),
  previewUrl: z.string().trim().max(2000),
  metaTitle: z.string().max(500),
  /** A short name for the site, for a browser tab or an installed app's name. */
  shortTitle: z.string().trim().max(100),
  metaDescription: z.string().max(5000),
  metaKeywords: z.array(z.string().trim().min(1).max(200)).max(100),
  metaImage: Attachment.nullable(),
  siteLogo: Attachment.nullable(),
  favicon: Attachment.nullable(),
  /** The logo drawn on the images of posts published while it is on; null turns it off. */
  watermark: Watermark.nullable(),
  googleTrackingId: z.string().trim().max(100),
  googleTagManagerId: z.string().trim().max(100),
  customScripts: z.array(z.string().max(100_000)).max(50),
  defaultPostStatus: z.enum(POST_STATUSES),
  /** On: visitors may comment on posts, and the website API serves the comments. */
  allowComments: z.boolean(),
  /** On: a visitor's comment waits for a moderator before it shows. */
  commentApproval: z.boolean(),
  /** On: visitors comment with only a name; off: only signed-in customers do. */
  guestComments: z.boolean(),
  /** Off: the editors don't underline Mongolian misspellings. */
  spellCheck: z.boolean(),
  postListPaging: z.enum(POST_LIST_PAGING),
  /** Posts on a page of the post list, when it loads a page at a time. */
  postListPerPage: z.number().int().min(10).max(100),
  /** The line a new post starts with; `{date}` is today. */
  postDateline: z.string().trim().max(500),
  /** The reactions visitors may leave on a post that sets none of its own. */
  postReactions: z.array(z.enum(REACTIONS)).max(REACTIONS.length),
  language: Language,
  languages: z.array(Language).max(50),
  postUrlField: z.enum(POST_URL_FIELDS),
  postUrlPrefix: PostUrlPrefix,
  languagePaths: LanguagePaths,
  categoryUrl: CategoryUrl,
  accessPolicy: z.enum(ACCESS_POLICIES),
  memberIds: z.array(Id).max(1000),
  /** Whether the portal's server may also add content through the website API. */
  portalAccess: z.enum(PORTAL_ACCESS),
  /** Off: the website API refuses every call for the website. */
  portalApiEnabled: z.boolean(),
  /** Off: banners are hidden in the plugin and the website API serves none. */
  bannersEnabled: z.boolean(),
  /** Off: the media library is hidden in the plugin; files keep joining it. */
  mediaEnabled: z.boolean(),
});

/** The default language is always one of the website's languages, listed first. */
const withLanguages = <T extends { language?: string; languages?: string[] }>(
  input: T,
  current?: Pick<Website, 'language' | 'languages'>,
) => {
  const language = input.language ?? current?.language ?? 'en';
  const languages = [...new Set([language, ...(input.languages ?? current?.languages ?? [])])];

  return { ...input, language, languages };
};

/** What the websites list's filter bar narrows by. */
const WEBSITE_FIELDS = {
  'subject.name': { type: 'text', expr: websites.name },
  'subject.domain': { type: 'text', expr: websites.domain },
  'subject.language': { type: 'select', expr: websites.language },
  'subject.languages': { type: 'select', expr: websites.languages, array: true },
  'subject.createdBy': { type: 'member', expr: websites.createdBy },
  'subject.createdAt': { type: 'date', expr: websites.createdAt },
} satisfies FilterFields;

/**
 * Every website, so members see what exists; `canOpen` says whether they may open it. `search`
 * matches the name and domain, `filter` is the list's filter bar on `WEBSITE_FIELDS`.
 */
const list = reads(PERMISSIONS.view)
  .route({
    summary:
      'Lists every website, searched by name or domain, with `canOpen` saying whether the member may open it',
  })
  .input(
    z
      .object({
        search: z.string().trim().max(200).optional(),
        filter: FilterParam.optional(),
      })
      .optional(),
  )
  .output(z.array(WebsiteRow.extend({ canOpen: z.boolean() })))
  .handler(async ({ input = {}, context: { tx, member } }) => {
    const pattern = input.search ? `%${escapeLike(input.search)}%` : undefined;

    return tx
      .select({ ...columns, canOpen: canOpen(member) })
      .from(websites)
      .where(
        and(
          pattern ? or(ilike(websites.name, pattern), ilike(websites.domain, pattern)) : undefined,
          compileFilter(WEBSITE_FIELDS, input.filter, { me: member.userId }),
        ),
      )
      .orderBy(asc(websites.name));
  });

const get = reads(PERMISSIONS.view)
  .route({ summary: "Returns one website's settings, languages and portal id" })
  .input(z.object({ id: Id }))
  .output(WebsiteRow)
  .handler(async ({ input, context: { tx, member } }) => openWebsite(tx, member, input.id));

/**
 * A website, on the portal the member picked: one made in Settings › Portals, a new one, or none
 * yet. A portal taken already is refused before the website is made; one core then fails to join
 * leaves the website without a portal, to pick in its settings.
 */
const create = callsCore(PERMISSIONS.manage)
  .route({
    summary:
      'Creates a website, optionally on a portal from Settings › Portals or a new one made in core',
  })
  .input(WebsiteFields.partial().extend({ name: Name, portal: PortalChoice.optional() }))
  .output(WebsiteRow)
  .handler(async ({ input: { portal, ...fields }, context: { member } }) => {
    if (portal?.kind === 'existing') await assertPortalFree(member.orgId, portal.portalId);

    const website = await withOrg(member.orgId, async (tx) => {
      const [created] = await tx
        .insert(websites)
        .values({
          ...withWatermarkSince(withLanguages(fields)),
          orgId: member.orgId,
          createdBy: member.userId,
        })
        .returning(columns);

      if (!created) throw new ORPCError('INTERNAL_SERVER_ERROR');

      // Most websites have a main menu: it is there to fill.
      await tx.insert(menus).values({
        orgId: member.orgId,
        websiteId: created.id,
        name: 'Main',
        code: 'main',
        order: 1,
      });
      await publishWebsiteCreated(tx, member, created);

      return created;
    });

    if (!portal) return website;

    return setWebsitePortal(member.orgId, null, website, portal).catch((error: unknown) => {
      logger.error(
        { err: error, orgId: member.orgId, websiteId: website.id, portal: portal.kind },
        'new website not put on its portal in core',
      );

      return website;
    });
  });

/**
 * Changing the default language moves the content with it (rehomeContent),
 * in the same transaction as the change.
 */
const update = writes(PERMISSIONS.manage)
  .route({
    summary:
      "Changes a website's settings; a new default language moves all its content to that language",
  })
  .input(WebsiteFields.partial().extend({ id: Id }))
  .output(WebsiteRow)
  .handler(async ({ input: { id, ...change }, context: { tx, member } }) => {
    const current = await openWebsite(tx, member, id, { lock: true });

    const next = withWatermarkSince(withLanguages(change, current), current);

    if (next.language !== current.language) {
      await rehomeContent(tx, id, current.language, next.language);
    }

    const [website] = await tx
      .update(websites)
      .set(next)
      .where(eq(websites.id, id))
      .returning(columns);

    if (!website) throw new ORPCError('NOT_FOUND', { message: 'No such website' });

    await publishWebsiteChanged(tx, member, current, website);

    return website;
  });

/** Deletes the website with everything on it, then takes it off its portal in core. */
const remove = callsCore(PERMISSIONS.manage)
  .route({
    summary:
      'Deletes a website with all its posts, pages, menus, categories and tags, and takes it off its portal',
  })
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { member } }) => {
    const { portalId } = await withOrg(member.orgId, async (tx) => {
      const website = await openWebsite(tx, member, input.id, { lock: true });

      await tx.delete(websites).where(eq(websites.id, input.id));
      // Its own log went with it, so the other websites' logs tell of it.
      await recordActivity(tx, member, [
        {
          websiteId: null,
          objectType: 'website',
          objectId: website.id,
          objectName: website.name,
          action: 'deleted',
        },
      ]);

      return website;
    });

    if (portalId) await leavePortal(member.orgId, input.id);

    return { id: input.id };
  });

export const websiteProcedures = { list, get, create, update, remove, ...signInProcedures };
