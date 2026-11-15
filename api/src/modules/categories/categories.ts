import { ORPCError } from '@orpc/server';
import { and, asc, count, eq, ilike, or, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { CATEGORY_STATUSES } from '#/db/enums.ts';
import { categories, posts } from '#/db/schema/posts.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite, readingLanguage, workingLanguage, type Website } from '../access.ts';
import { escapeLike, Id, Language, Name, Paging, SlugInput } from '../inputs.ts';
import { type FilterFields, filterSql, ListFilterParam } from '../list-filter.ts';
import { columnsOf, InLanguage, Removed, Translated } from '../outputs.ts';
import { createSlug, freeSlug } from '../slugs.ts';
import {
  CustomFieldsData,
  inLanguage,
  inLanguageOne,
  removeTranslations,
  saveTranslations,
  splitChange,
  TranslationInput,
  translationsOf,
  upsertTranslation,
} from '../translations/fields.ts';

const columns = columnsOf(categories);

export const categoryColumns = columns;

export const Category = createSelectSchema(categories).omit({ orgId: true });

const CategoryFields = z.object({
  name: Name.optional(),
  slug: SlugInput.optional(),
  description: z.string().max(100_000).optional(),
  parentId: Id.nullable().optional(),
  status: z.enum(CATEGORY_STATUSES).optional(),
  customFieldsData: CustomFieldsData.optional(),
  translations: z.array(TranslationInput).max(50).optional(),
});

/** The parent must be on the same website and must not be the category or one under it. */
const checkParent = async (tx: Tx, websiteId: string, parentId: string, selfId?: string) => {
  const [parent] = await tx
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.id, parentId), eq(categories.websiteId, websiteId)));

  if (!parent)
    throw new ORPCError('BAD_REQUEST', { message: 'The parent category is not on this website' });

  if (!selfId) return;

  const { rows } = await tx.execute<{ id: string }>(sql`
    with recursive up as (
      select id, parent_id from ${categories} where id = ${parentId}
      union all
      select c.id, c.parent_id from ${categories} c join up on c.id = up.parent_id
    )
    select id from up where id = ${selfId} limit 1`);

  if (rows.length)
    throw new ORPCError('BAD_REQUEST', { message: 'A category cannot sit under itself' });
};

/** What the categories list's filter bar narrows by. */
const CATEGORY_FIELDS: FilterFields = {
  'subject.name': { column: categories.name, type: 'text' },
  'subject.slug': { column: categories.slug, type: 'text' },
  'subject.status': { column: categories.status, type: 'select' },
  'subject.parentId': { column: categories.parentId, type: 'select' },
  'subject.createdAt': { column: categories.createdAt, type: 'date' },
};

const list = reads(PERMISSIONS.view)
  .input(
    Paging.extend({
      filter: ListFilterParam.optional(),
      websiteId: Id,
      language: Language.optional(),
      search: z.string().trim().max(200).optional(),
      status: z.enum(CATEGORY_STATUSES).optional(),
      perPage: z.number().int().min(1).max(1000).default(200),
    }),
  )
  .output(z.object({ categories: z.array(Category.extend(Translated)), totalCount: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const language = readingLanguage(member, website, input.language);
    const pattern = input.search ? `%${escapeLike(input.search)}%` : undefined;
    const where = and(
      eq(categories.websiteId, website.id),
      pattern ? or(ilike(categories.name, pattern), ilike(categories.slug, pattern)) : undefined,
      input.status ? eq(categories.status, input.status) : undefined,
      input.filter ? filterSql(input.filter, CATEGORY_FIELDS, member.userId) : undefined,
    );
    const rows = await tx
      .select(columns)
      .from(categories)
      .where(where)
      .orderBy(asc(categories.name))
      .limit(input.perPage)
      .offset((input.page - 1) * input.perPage);
    const [total] = await tx.select({ value: count() }).from(categories).where(where);

    return {
      categories: await inLanguage(tx, 'category', rows, language, website.language),
      totalCount: total?.value ?? 0,
    };
  });

const openCategory = async (tx: Tx, id: string) => {
  const [category] = await tx.select(columns).from(categories).where(eq(categories.id, id));

  if (!category) throw new ORPCError('NOT_FOUND', { message: 'No such category' });

  return category;
};

const get = reads(PERMISSIONS.view)
  .input(z.object({ id: Id, language: Language.optional() }))
  .output(z.object({ category: Category.extend(Translated), ...InLanguage }))
  .handler(async ({ input, context: { tx, member } }) => {
    const found = await openCategory(tx, input.id);
    const website = await openWebsite(tx, member, found.websiteId);
    const language = readingLanguage(member, website, input.language);
    const category = await inLanguageOne(tx, 'category', found, language, website.language);

    return { category, language, translations: await translationsOf(tx, 'category', found.id) };
  });

export const NewCategory = CategoryFields.extend({ name: Name });

/** Creates a category on a locked website; the slug is the first free one from the slug or name. */
export const createCategory = async (
  tx: Tx,
  website: Website,
  { translations, ...fields }: z.infer<typeof NewCategory>,
) => {
  if (fields.parentId) await checkParent(tx, website.id, fields.parentId);

  const slug = await freeSlug(tx, categories, website.id, createSlug(fields.slug || fields.name));
  const [category] = await tx
    .insert(categories)
    .values({ ...fields, slug, orgId: website.orgId, websiteId: website.id })
    .returning(columns);

  if (!category) throw new ORPCError('INTERNAL_SERVER_ERROR');

  await saveTranslations(
    tx,
    { orgId: website.orgId, websiteId: website.id, objectType: 'category', objectId: category.id },
    translations ?? [],
    website.language,
  );

  return category;
};

const create = writes(PERMISSIONS.manage)
  .input(NewCategory.extend({ websiteId: Id }))
  .output(Category)
  .handler(async ({ input: { websiteId, ...fields }, context: { tx, member } }) =>
    createCategory(tx, await openWebsite(tx, member, websiteId, { lock: true }), fields),
  );

/** Renaming in the default language renames the slug too, unless a slug is given. */
const update = writes(PERMISSIONS.manage)
  .input(CategoryFields.extend({ id: Id, language: Language.optional() }))
  .output(Category)
  .handler(
    async ({
      input: { id, language: asked, translations, ...fields },
      context: { tx, member },
    }) => {
      const existing = await openCategory(tx, id);
      const website = await openWebsite(tx, member, existing.websiteId, { lock: true });
      const language = workingLanguage(member, website, asked);
      const target = {
        orgId: member.orgId,
        websiteId: website.id,
        objectType: 'category' as const,
        objectId: id,
      };
      const { base, translated } = splitChange('category', fields, language, website.language);

      if (base.parentId) await checkParent(tx, website.id, base.parentId, id);

      if (translated) await upsertTranslation(tx, target, { language, ...translated });

      const slugFrom = base.slug || base.name;
      const slug = slugFrom
        ? await freeSlug(tx, categories, website.id, createSlug(slugFrom), id)
        : undefined;
      const [category] = await tx
        .update(categories)
        .set({ ...base, ...(slug ? { slug } : {}), updatedAt: new Date() })
        .where(eq(categories.id, id))
        .returning(columns);

      if (!category) throw new ORPCError('NOT_FOUND', { message: 'No such category' });

      await saveTranslations(
        tx,
        target,
        (translations ?? []).filter((t) => t.language !== language),
        website.language,
      );

      return category;
    },
  );

const toggleStatus = writes(PERMISSIONS.manage)
  .input(z.object({ id: Id }))
  .output(Category)
  .handler(async ({ input, context: { tx, member } }) => {
    const existing = await openCategory(tx, input.id);

    await openWebsite(tx, member, existing.websiteId);

    const [category] = await tx
      .update(categories)
      .set({ status: existing.status === 'active' ? 'inactive' : 'active' })
      .where(eq(categories.id, input.id))
      .returning(columns);

    if (!category) throw new ORPCError('NOT_FOUND', { message: 'No such category' });

    return category;
  });

/** Its posts lose the category and its children move up to the top level. */
const remove = writes(PERMISSIONS.manage)
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    const existing = await openCategory(tx, input.id);

    await openWebsite(tx, member, existing.websiteId);
    await tx
      .update(posts)
      .set({ categoryIds: sql`array_remove(${posts.categoryIds}, ${input.id})` })
      .where(
        and(eq(posts.websiteId, existing.websiteId), sql`${input.id} = any(${posts.categoryIds})`),
      );
    await removeTranslations(tx, 'category', [input.id]);
    await tx.delete(categories).where(eq(categories.id, input.id));

    return { id: input.id };
  });

export const categoryProcedures = { list, get, create, update, toggleStatus, remove };
