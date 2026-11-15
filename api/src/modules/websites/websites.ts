import { ORPCError } from '@orpc/server';
import { and, asc, eq, ilike, or } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { ACCESS_POLICIES, POST_STATUSES, POST_URL_FIELDS } from '#/db/enums.ts';
import { websites } from '#/db/schema/websites.ts';
import { reads, writes } from '#/orpc.ts';
import { canOpen, openWebsite, type Website } from '../access.ts';
import { Attachment, escapeLike, Id, Language, Name } from '../inputs.ts';
import { type FilterFields, filterSql, ListFilterParam } from '../list-filter.ts';
import { columnsOf, Removed } from '../outputs.ts';
import { rehomeContent } from '../translations/rehome.ts';
import { publishWebsiteChanged, publishWebsiteCreated } from './activity.ts';

const columns = columnsOf(websites);

export const WebsiteRow = createSelectSchema(websites).omit({ orgId: true });

/** `posts`, `/posts/`, ` blog ` → `/posts`, `/blog`. */
const PostUrlPrefix = z
  .string()
  .trim()
  .max(200)
  .transform((value) => `/${value.replaceAll(/^\/+|\/+$/gu, '')}`)
  .transform((value) => (value === '/' ? '/posts' : value));

const WebsiteFields = z.object({
  name: Name,
  description: z.string().max(5000),
  domain: z.string().trim().max(500),
  publicUrl: z.string().trim().max(2000),
  metaTitle: z.string().max(500),
  metaDescription: z.string().max(5000),
  metaKeywords: z.array(z.string().trim().min(1).max(200)).max(100),
  metaImage: Attachment.nullable(),
  siteLogo: Attachment.nullable(),
  favicon: Attachment.nullable(),
  googleTrackingId: z.string().trim().max(100),
  googleTagManagerId: z.string().trim().max(100),
  customScripts: z.array(z.string().max(100_000)).max(50),
  defaultPostStatus: z.enum(POST_STATUSES),
  allowComments: z.boolean(),
  language: Language,
  languages: z.array(Language).max(50),
  postUrlField: z.enum(POST_URL_FIELDS),
  postUrlPrefix: PostUrlPrefix,
  accessPolicy: z.enum(ACCESS_POLICIES),
  memberIds: z.array(Id).max(1000),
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
const WEBSITE_FIELDS: FilterFields = {
  'subject.name': { column: websites.name, type: 'text' },
  'subject.domain': { column: websites.domain, type: 'text' },
  'subject.language': { column: websites.language, type: 'select' },
  'subject.languages': { column: websites.languages, type: 'select', array: true },
  'subject.createdBy': { column: websites.createdBy, type: 'member' },
  'subject.createdAt': { column: websites.createdAt, type: 'date' },
};

/**
 * Every website, so members see what exists; `canOpen` says whether they may open it. `search`
 * matches the name and domain, `filter` is the list's filter bar on `WEBSITE_FIELDS`.
 */
const list = reads(PERMISSIONS.view)
  .input(
    z
      .object({
        search: z.string().trim().max(200).optional(),
        filter: ListFilterParam.optional(),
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
          input.filter ? filterSql(input.filter, WEBSITE_FIELDS, member.userId) : undefined,
        ),
      )
      .orderBy(asc(websites.name));
  });

const get = reads(PERMISSIONS.view)
  .input(z.object({ id: Id }))
  .output(WebsiteRow)
  .handler(async ({ input, context: { tx, member } }) => openWebsite(tx, member, input.id));

const create = writes(PERMISSIONS.manage)
  .input(WebsiteFields.partial().extend({ name: Name }))
  .output(WebsiteRow)
  .handler(async ({ input, context: { tx, member } }) => {
    const [website] = await tx
      .insert(websites)
      .values({ ...withLanguages(input), orgId: member.orgId, createdBy: member.userId })
      .returning(columns);

    if (!website) throw new ORPCError('INTERNAL_SERVER_ERROR');

    await publishWebsiteCreated(tx, member, website);

    return website;
  });

/**
 * Changing the default language moves the content with it (rehomeContent),
 * in the same transaction as the change.
 */
const update = writes(PERMISSIONS.manage)
  .input(WebsiteFields.partial().extend({ id: Id }))
  .output(WebsiteRow)
  .handler(async ({ input: { id, ...change }, context: { tx, member } }) => {
    const current = await openWebsite(tx, member, id, { lock: true });
    const next = withLanguages(change, current);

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

/** Deletes the website with everything on it, its API key included. */
const remove = writes(PERMISSIONS.manage)
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    await openWebsite(tx, member, input.id, { lock: true });
    await tx.delete(websites).where(eq(websites.id, input.id));

    return { id: input.id };
  });

export const websiteProcedures = { list, get, create, update, remove };
