import { Body } from '../body.ts';
import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { randomUUID } from 'node:crypto';
import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, count, desc, eq, ilike, inArray, or } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { PAGE_STATUSES } from '#/db/enums.ts';
import { pages } from '#/db/schema/pages.ts';
import { PageItem } from '#/db/schema/shapes.ts';
import { reads, writes } from '#/orpc.ts';
import { inOrder } from '#/sequence.ts';
import { openWebsite, readingLanguage, workingLanguage, type Website } from '../access.ts';
import { allowedFields } from '../custom-fields.ts';
import { Id, Ids, Language, MediaInput, Name, Paging, SeoInput, SlugInput } from '../inputs.ts';
import { checkParent } from '../parents.ts';
import { takeLanguage } from '../list-filter.ts';
import { removeLocks, requireNotEditedByOther, withEditors } from '../locks/editors.ts';
import { columnsOf, EditingBy, InLanguage, Removed, Translated } from '../outputs.ts';
import { type Actor, watchTranslations } from '../activity.ts';
import { createSlug, freeSlug, keepFormerSlug } from '../slugs.ts';
import {
  inLanguage,
  inLanguageOne,
  saveTranslations,
  splitChange,
  TranslationInput,
  translationsOf,
  upsertTranslation,
} from '../translations/fields.ts';
import { live } from '../trash/live.ts';
import { recordPageRevision } from '../revisions/record.ts';
import { publishPageChanged, publishPageCreated, publishPageDeleted } from './activity.ts';

const columns = columnsOf(pages);

export const pageColumns = columns;

export const Page = createSelectSchema(pages).omit({ orgId: true });

const PageFields = MediaInput.extend({
  name: Name.optional(),
  slug: SlugInput.optional(),
  description: z.string().max(100_000).optional(),
  content: Body.optional(),
  layout: z.string().trim().max(200).optional(),
  status: z.enum(PAGE_STATUSES).optional(),
  coverImage: z.string().trim().max(2000).optional(),
  ...SeoInput.shape,
  parentId: Id.nullable().optional(),
  pageItems: z
    .array(PageItem.extend({ id: PageItem.shape.id.optional() }))
    .max(500)
    .transform((items) => items.map((item) => ({ ...item, id: item.id ?? randomUUID() })))
    .optional(),
  translations: z.array(TranslationInput).max(50).optional(),
});

/** What the pages list's filter bar narrows by. */
const PAGE_FIELDS = {
  'subject.name': { type: 'text', expr: pages.name },
  'subject.slug': { type: 'text', expr: pages.slug },
  'subject.status': { type: 'select', expr: pages.status },
  'subject.createdBy': { type: 'member', expr: pages.createdBy },
  'subject.createdAt': { type: 'date', expr: pages.createdAt },
  'subject.updatedAt': { type: 'date', expr: pages.updatedAt },
} satisfies FilterFields;

/**
 * A website's pages, newest first; `filter`'s `subject.language` picks the reading language.
 * `ids` reads the ones a form has picked.
 */
const list = reads(PERMISSIONS.view)
  .route({
    summary:
      "Lists a website's pages newest first, a page at a time, by search or filter; `ids` reads the given pages",
  })
  .input(
    Paging.extend({
      websiteId: Id,
      ids: Ids.optional(),
      language: Language.optional(),
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
    }),
  )
  .output(
    z.object({
      pages: z.array(Page.extend({ ...Translated, ...EditingBy })),
      totalCount: z.number(),
      /** The language the pages are read in. */
      language: z.string(),
    }),
  )
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const picked = takeLanguage(input.filter);
    const language = readingLanguage(member, website, input.language ?? picked.language);
    const pattern = input.search ? `%${escapeLike(input.search)}%` : undefined;

    const where = and(
      eq(pages.websiteId, website.id),
      live(pages),
      input.ids ? inArray(pages.id, input.ids) : undefined,
      pattern ? or(ilike(pages.name, pattern), ilike(pages.slug, pattern)) : undefined,
      compileFilter(PAGE_FIELDS, picked.rest, { me: member.userId }),
    );

    const rows = await tx
      .select(columns)
      .from(pages)
      .where(where)
      .orderBy(desc(pages.createdAt), desc(pages.id))
      .limit(input.perPage)
      .offset((input.page - 1) * input.perPage);

    const [total] = await tx.select({ value: count() }).from(pages).where(where);

    const read = await inLanguage(tx, 'page', rows, language, website.language);

    return { pages: await withEditors(tx, 'page', read), totalCount: total?.value ?? 0, language };
  });

export const openPage = async (tx: Tx, id: string) => {
  const [page] = await tx
    .select(columns)
    .from(pages)
    .where(and(eq(pages.id, id), live(pages)));

  if (!page) throw new ORPCError('NOT_FOUND', { message: 'No such page' });

  return page;
};

const get = reads(PERMISSIONS.view)
  .route({ summary: 'Returns one page in a language, with its translations' })
  .input(z.object({ id: Id, language: Language.optional() }))
  .output(z.object({ page: Page.extend(Translated), ...InLanguage }))
  .handler(async ({ input, context: { tx, member } }) => {
    const found = await openPage(tx, input.id);
    const website = await openWebsite(tx, member, found.websiteId);
    const language = readingLanguage(member, website, input.language);
    const page = await inLanguageOne(tx, 'page', found, language, website.language);

    return { page, language, translations: await translationsOf(tx, 'page', found.id) };
  });

export const NewPage = PageFields.extend({ name: Name });

/**
 * Creates a page on a locked website; the slug is the first free one from the slug or name.
 * `actor` is the member, or null for the website's server.
 */
export const createPage = async (
  tx: Tx,
  website: Website,
  { translations, ...fields }: z.infer<typeof NewPage>,
  actor: Actor,
) => {
  const createdBy = actor?.userId ?? null;

  if (fields.parentId) await checkParent(tx, pages, website.id, fields.parentId);

  const slug = await freeSlug(tx, 'page', website.id, createSlug(fields.slug || fields.name));

  const [page] = await tx
    .insert(pages)
    .values({ ...fields, slug, orgId: website.orgId, websiteId: website.id, createdBy })
    .returning(columns);

  if (!page) throw new ORPCError('INTERNAL_SERVER_ERROR');

  await saveTranslations(
    tx,
    { orgId: website.orgId, websiteId: website.id, objectType: 'page', objectId: page.id },
    translations ?? [],
    website.language,
  );
  await publishPageCreated(tx, actor, page);

  if (actor) {
    await recordPageRevision(tx, { website, page, before: null, userId: actor.userId });
  }

  return page;
};

const create = writes(PERMISSIONS.manage)
  .route({ summary: 'Creates a page on a website, as a draft or published' })
  .input(NewPage.extend({ websiteId: Id }))
  .output(Page)
  .handler(async ({ input: { websiteId, ...fields }, context: { tx, member } }) =>
    createPage(
      tx,
      await openWebsite(tx, member, websiteId, { lock: true }),
      allowedFields(member, fields),
      member,
    ),
  );

/** A page keeps its address when renamed; only a new slug changes it. */
const update = writes(PERMISSIONS.manage)
  .route({
    summary:
      'Changes a page in a language; it keeps its address when renamed, and only a new slug changes it',
  })
  .input(PageFields.extend({ id: Id, language: Language.optional() }))
  .output(Page)
  .handler(async ({ input: { id, language: asked, ...asGiven }, context: { tx, member } }) => {
    const { translations, ...fields } = allowedFields(member, asGiven);
    const existing = await openPage(tx, id);
    const website = await openWebsite(tx, member, existing.websiteId, { lock: true });

    await requireNotEditedByOther(tx, member, 'page', [id]);

    const language = workingLanguage(member, website, asked);

    const target = {
      orgId: member.orgId,
      websiteId: website.id,
      objectType: 'page' as const,
      objectId: id,
    };

    const { base, translated } = splitChange('page', fields, language, website.language);
    const watched = await watchTranslations(tx, 'page', id);

    if (base.parentId) await checkParent(tx, pages, website.id, base.parentId, id);

    if (translated) await upsertTranslation(tx, target, { language, ...translated });

    const slug = base.slug
      ? await freeSlug(tx, 'page', website.id, createSlug(base.slug), id)
      : undefined;

    const [page] = await tx
      .update(pages)
      .set({ ...base, slug, updatedAt: new Date() })
      .where(eq(pages.id, id))
      .returning(columns);

    if (!page) throw new ORPCError('NOT_FOUND', { message: 'No such page' });

    if (existing.status === 'published') await keepFormerSlug(tx, target, existing.slug, page.slug);

    if (language === website.language) {
      await recordPageRevision(tx, { website, page, before: existing, userId: member.userId });
    }

    await saveTranslations(
      tx,
      target,
      (translations ?? []).filter((t) => t.language !== language),
      website.language,
    );
    await publishPageChanged(tx, member, existing, page, await watched.changed());

    return page;
  });

/**
 * Moves the pages to the Trash as the member did: they keep their translations there, and the
 * pages under them move to the top level.
 */
export const trashPages = async (tx: Tx, member: PluginMember, found: z.infer<typeof Page>[]) => {
  const ids = found.map((page) => page.id);

  await tx.update(pages).set({ parentId: null }).where(inArray(pages.parentId, ids));
  await tx
    .update(pages)
    .set({ deletedAt: new Date(), deletedBy: member.userId })
    .where(inArray(pages.id, ids));
  await removeLocks(tx, 'page', ids);
  await inOrder(found, (page) => publishPageDeleted(tx, member, page));
};

const remove = writes(PERMISSIONS.manage)
  .route({
    summary:
      'Moves a page to the Trash, where it can be restored for 30 days; the pages under it move to the top level',
  })
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    const existing = await openPage(tx, input.id);

    await openWebsite(tx, member, existing.websiteId);
    await trashPages(tx, member, [existing]);

    return { id: input.id };
  });

export const pageProcedures = { list, get, create, update, remove };
