import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { randomUUID } from 'node:crypto';
import { cursorPageOf } from '@erxes/core-contract';
import { ORPCError } from '@orpc/server';
import { and, eq, ilike, inArray, or } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { pages } from '#/db/schema/pages.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite, readingLanguage, workingLanguage, type Website } from '../access.ts';
import { Id, Ids, Language, LongText, MediaInput, Name, SlugInput } from '../inputs.ts';
import { CursorQuery, keysetPage } from '../keyset.ts';
import { checkParent } from '../parents.ts';
import { takeLanguage } from '../list-filter.ts';
import { columnsOf, InLanguage, LANGUAGES_MAX, Removed, Translated } from '../outputs.ts';
import { type Actor, watchTranslations } from '../activity.ts';
import { createSlug, freeSlug } from '../slugs.ts';
import {
  inLanguage,
  inLanguageOne,
  removeTranslations,
  saveTranslations,
  splitChange,
  TranslationInput,
  translationsOf,
  upsertTranslation,
} from '../translations/fields.ts';
import { publishPageChanged, publishPageCreated, publishPageDeleted } from './activity.ts';

const columns = columnsOf(pages);

export const pageColumns = columns;

export const Page = createSelectSchema(pages).omit({ orgId: true });

const PageItem = z.object({
  id: z.string().max(100).optional(),
  name: z.string().max(500).optional(),
  type: z.string().trim().min(1).max(100),
  content: z.unknown().optional(),
  order: z.number().int(),
  objectType: z.string().max(100).optional(),
  objectId: z.string().max(100).optional(),
  config: z.unknown().optional(),
});

const PageFields = MediaInput.extend({
  name: Name.optional(),
  slug: SlugInput.optional(),
  description: z.string().max(100_000).optional(),
  content: LongText.optional(),
  layout: z.string().trim().max(200).optional(),
  status: z.string().trim().max(50).optional(),
  coverImage: z.string().trim().max(2000).optional(),
  parentId: Id.nullable().optional(),
  pageItems: z
    .array(PageItem)
    .max(500)
    .transform((items) => items.map((item) => ({ ...item, id: item.id ?? randomUUID() })))
    .optional(),
  translations: z.array(TranslationInput).max(LANGUAGES_MAX).optional(),
});

/** What the pages list's filter bar narrows by. */
const PAGE_FIELDS = {
  'subject.name': { type: 'text', expr: pages.name },
  'subject.slug': { type: 'text', expr: pages.slug },
  'subject.createdBy': { type: 'member', expr: pages.createdBy },
  'subject.createdAt': { type: 'date', expr: pages.createdAt },
  'subject.updatedAt': { type: 'date', expr: pages.updatedAt },
} satisfies FilterFields;

/**
 * A keyset page of the website's pages, newest first, in core's shape (`cursorPageOf`);
 * `filter`'s `subject.language` picks the reading language. `ids` reads the ones a form has picked.
 */
const list = reads(PERMISSIONS.view)
  .input(
    CursorQuery.extend({
      websiteId: Id,
      ids: Ids.optional(),
      language: Language.optional(),
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
    }),
  )
  .output(cursorPageOf(Page.extend(Translated)))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const picked = takeLanguage(input.filter);
    const language = readingLanguage(member, website, input.language ?? picked.language);
    const pattern = input.search ? `%${escapeLike(input.search)}%` : undefined;

    const page = await keysetPage(
      tx,
      {
        table: pages,
        id: pages.id,
        sort: pages.createdAt,
        descending: true,
        scope: eq(pages.websiteId, website.id),
      },
      and(
        input.ids ? inArray(pages.id, input.ids) : undefined,
        pattern ? or(ilike(pages.name, pattern), ilike(pages.slug, pattern)) : undefined,
        compileFilter(PAGE_FIELDS, picked.rest, { me: member.userId }),
      ),
      input,
      (where, orderBy, limit) =>
        tx
          .select(columns)
          .from(pages)
          .where(where)
          .orderBy(...orderBy)
          .limit(limit),
    );

    return { ...page, data: await inLanguage(tx, 'page', page.data, language, website.language) };
  });

const openPage = async (tx: Tx, id: string) => {
  const [page] = await tx.select(columns).from(pages).where(eq(pages.id, id));

  if (!page) throw new ORPCError('NOT_FOUND', { message: 'No such page' });

  return page;
};

const get = reads(PERMISSIONS.view)
  .input(z.object({ id: Id, language: Language.optional() }))
  .output(z.object({ page: Page.extend(Translated), ...InLanguage }))
  .handler(async ({ input, context: { tx, member } }) => {
    const found = await openPage(tx, input.id);
    const website = await openWebsite(tx, member, found.websiteId);
    const language = readingLanguage(member, website, input.language);
    const page = await inLanguageOne(tx, 'page', found, language, website.language);

    return {
      page,
      language,
      translations: await translationsOf(tx, 'page', found.id, website.languages),
    };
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

  const slug = await freeSlug(tx, pages, website.id, createSlug(fields.slug || fields.name));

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

  return page;
};

const create = writes(PERMISSIONS.manage)
  .input(NewPage.extend({ websiteId: Id }))
  .output(Page)
  .handler(async ({ input: { websiteId, ...fields }, context: { tx, member } }) =>
    createPage(tx, await openWebsite(tx, member, websiteId, { lock: true }), fields, member),
  );

/** A page keeps its address when renamed; only a new slug changes it. */
const update = writes(PERMISSIONS.manage)
  .input(PageFields.extend({ id: Id, language: Language.optional() }))
  .output(Page)
  .handler(
    async ({
      input: { id, language: asked, translations, ...fields },
      context: { tx, member },
    }) => {
      const existing = await openPage(tx, id);
      const website = await openWebsite(tx, member, existing.websiteId, { lock: true });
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
        ? await freeSlug(tx, pages, website.id, createSlug(base.slug), id)
        : undefined;

      const [page] = await tx
        .update(pages)
        .set({ ...base, slug, updatedAt: new Date() })
        .where(eq(pages.id, id))
        .returning(columns);

      if (!page) throw new ORPCError('NOT_FOUND', { message: 'No such page' });

      await saveTranslations(
        tx,
        target,
        (translations ?? []).filter((t) => t.language !== language),
        website.language,
      );
      await publishPageChanged(tx, member, existing, page, await watched.changed());

      return page;
    },
  );

const remove = writes(PERMISSIONS.manage)
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    const existing = await openPage(tx, input.id);

    await openWebsite(tx, member, existing.websiteId);
    await removeTranslations(tx, 'page', [input.id]);
    await tx.delete(pages).where(eq(pages.id, input.id));
    await publishPageDeleted(tx, member, existing);

    return { id: input.id };
  });

export const pageProcedures = { list, get, create, update, remove };
