import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, asc, count, eq, ilike, inArray, or } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { CATEGORY_STATUSES } from '#/db/enums.ts';
import { categories } from '#/db/schema/posts.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite, readingLanguage, workingLanguage, type Website } from '../access.ts';
import { type Actor, changedFields, trackFields, watchTranslations } from '../activity.ts';
import { allowedFields } from '../custom-fields.ts';
import { allowedCategories } from '../post-scope.ts';
import { Id, Language, Name, Paging, SeoInput, SlugInput } from '../inputs.ts';
import { checkParent } from '../parents.ts';
import { postCounts } from './counts.ts';
import { categoryRemoveProcedures } from './remove.ts';
import { live } from '../trash/live.ts';
import { columnsOf, InLanguage, Translated } from '../outputs.ts';
import { createSlug, freeSlug, keepFormerSlug } from '../slugs.ts';
import {
  CustomFieldsData,
  inLanguage,
  inLanguageOne,
  saveTranslations,
  splitChange,
  TranslationInput,
  translationsOf,
  upsertTranslation,
} from '../translations/fields.ts';
import { publishStructureChanged } from '../websites/activity.ts';

/** A category's columns; its pinned posts are read through `categoryPins`, never with the row. */
const { pinnedPostIds: _pinnedPostIds, ...columns } = columnsOf(categories);

export const categoryColumns = columns;

export const Category = createSelectSchema(categories).omit({ orgId: true, pinnedPostIds: true });

const CategoryFields = z.object({
  name: Name.optional(),
  slug: SlugInput.optional(),
  description: z.string().max(100_000).optional(),
  parentId: Id.nullable().optional(),
  status: z.enum(CATEGORY_STATUSES).optional(),
  ...SeoInput.shape,
  customFieldsData: CustomFieldsData.optional(),
  translations: z.array(TranslationInput).max(50).optional(),
});

/** What the categories list's filter bar narrows by. */
const CATEGORY_FIELDS = {
  'subject.name': { type: 'text', expr: categories.name },
  'subject.slug': { type: 'text', expr: categories.slug },
  'subject.status': { type: 'select', expr: categories.status },
  'subject.parentId': { type: 'select', expr: categories.parentId },
  'subject.createdAt': { type: 'date', expr: categories.createdAt },
} satisfies FilterFields;

const list = reads(PERMISSIONS.view)
  .route({
    summary:
      "Lists a website's post categories (200 a page by default), by search, active or inactive status, or filter, read in the asked language, each with how many posts are in it",
  })
  .input(
    Paging.extend({
      filter: FilterParam.optional(),
      websiteId: Id,
      language: Language.optional(),
      search: z.string().trim().max(200).optional(),
      status: z.enum(CATEGORY_STATUSES).optional(),
      perPage: z.number().int().min(1).max(1000).default(200),
    }),
  )
  .output(
    z.object({
      categories: z.array(Category.extend({ ...Translated, postCount: z.number() })),
      totalCount: z.number(),
    }),
  )
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const language = readingLanguage(member, website, input.language);
    const pattern = input.search ? `%${escapeLike(input.search)}%` : undefined;
    const allowed = await allowedCategories(tx, member, website.id);

    const where = and(
      eq(categories.websiteId, website.id),
      live(categories),
      allowed ? inArray(categories.id, [...allowed]) : undefined,
      pattern ? or(ilike(categories.name, pattern), ilike(categories.slug, pattern)) : undefined,
      input.status ? eq(categories.status, input.status) : undefined,
      compileFilter(CATEGORY_FIELDS, input.filter, { me: member.userId }),
    );

    const rows = await tx
      .select(columns)
      .from(categories)
      .where(where)
      .orderBy(asc(categories.name))
      .limit(input.perPage)
      .offset((input.page - 1) * input.perPage);

    const [total] = await tx.select({ value: count() }).from(categories).where(where);

    const counts = await postCounts(
      tx,
      website.id,
      rows.map((row) => row.id),
    );

    const counted = rows.map((row) => ({ ...row, postCount: counts.get(row.id) ?? 0 }));

    return {
      categories: await inLanguage(tx, 'category', counted, language, website.language),
      totalCount: total?.value ?? 0,
    };
  });

/** The fields the activity log keeps the changes of. */
const TRACKED = trackFields<keyof z.infer<typeof Category>>(
  ['name', 'slug', 'parentId', 'status', 'seoTitle', 'seoDescription', 'seoKeywords'],
  ['description', 'seoImage', 'customFieldsData'],
);

const openCategory = async (tx: Tx, id: string) => {
  const [category] = await tx
    .select(columns)
    .from(categories)
    .where(and(eq(categories.id, id), live(categories)));

  if (!category) throw new ORPCError('NOT_FOUND', { message: 'No such category' });

  return category;
};

const get = reads(PERMISSIONS.view)
  .route({ summary: 'Returns one category in a language, with its translations' })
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
  actor: Actor,
) => {
  if (fields.parentId) await checkParent(tx, categories, website.id, fields.parentId);

  const slug = await freeSlug(tx, 'category', website.id, createSlug(fields.slug || fields.name));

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
  await publishStructureChanged(tx, actor, website, [
    { objectType: 'category', objectId: category.id, objectName: category.name, action: 'created' },
  ]);

  return category;
};

const create = writes(PERMISSIONS.manage)
  .route({ summary: 'Creates a post category on a website, at the top level or under a parent' })
  .input(NewCategory.extend({ websiteId: Id }))
  .output(Category)
  .handler(async ({ input: { websiteId, ...fields }, context: { tx, member } }) =>
    createCategory(
      tx,
      await openWebsite(tx, member, websiteId, { lock: true }),
      allowedFields(member, fields),
      member,
    ),
  );

/** Renaming in the default language renames the slug too, unless a slug is given. */
const update = writes(PERMISSIONS.manage)
  .route({
    summary:
      'Changes a category in a language; renaming it in the default language renames its slug too, unless a slug is given',
  })
  .input(CategoryFields.extend({ id: Id, language: Language.optional() }))
  .output(Category)
  .handler(async ({ input: { id, language: asked, ...asGiven }, context: { tx, member } }) => {
    const { translations, ...fields } = allowedFields(member, asGiven);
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

    if (base.parentId) await checkParent(tx, categories, website.id, base.parentId, id);

    const texts = await watchTranslations(tx, 'category', id);

    if (translated) await upsertTranslation(tx, target, { language, ...translated });

    const slugFrom = base.slug || base.name;

    const slug = slugFrom
      ? await freeSlug(tx, 'category', website.id, createSlug(slugFrom), id)
      : undefined;

    const [category] = await tx
      .update(categories)
      .set({ ...base, ...(slug ? { slug } : {}), updatedAt: new Date() })
      .where(eq(categories.id, id))
      .returning(columns);

    if (!category) throw new ORPCError('NOT_FOUND', { message: 'No such category' });

    await keepFormerSlug(tx, target, existing.slug, category.slug);
    await saveTranslations(
      tx,
      target,
      (translations ?? []).filter((t) => t.language !== language),
      website.language,
    );
    await publishStructureChanged(tx, member, website, [
      {
        objectType: 'category',
        objectId: id,
        objectName: category.name,
        action: 'changed',
        edit: {
          changes: changedFields(existing, category, TRACKED),
          translated: await texts.changed(),
        },
      },
    ]);

    return category;
  });

const toggleStatus = writes(PERMISSIONS.manage)
  .route({ summary: 'Switches a category between active and inactive' })
  .input(z.object({ id: Id }))
  .output(Category)
  .handler(async ({ input, context: { tx, member } }) => {
    const existing = await openCategory(tx, input.id);
    const website = await openWebsite(tx, member, existing.websiteId);

    const [category] = await tx
      .update(categories)
      .set({ status: existing.status === 'active' ? 'inactive' : 'active' })
      .where(eq(categories.id, input.id))
      .returning(columns);

    if (!category) throw new ORPCError('NOT_FOUND', { message: 'No such category' });

    await publishStructureChanged(tx, member, website, [
      {
        objectType: 'category',
        objectId: category.id,
        objectName: category.name,
        action: 'changed',
        edit: { changes: changedFields(existing, category, TRACKED), translated: [] },
      },
    ]);

    return category;
  });

export const categoryProcedures = {
  list,
  get,
  create,
  update,
  toggleStatus,
  ...categoryRemoveProcedures,
};
