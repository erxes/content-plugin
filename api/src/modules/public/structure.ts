import { ORPCError } from '@orpc/server';
import { and, asc, desc, eq, or } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { menuItems, pages } from '#/db/schema/pages.ts';
import { categories, postTypes, tags } from '#/db/schema/posts.ts';
import type { Website } from '../access.ts';
import { categoryColumns } from '../categories/categories.ts';
import { Language } from '../inputs.ts';
import { withLinks } from '../menus/links.ts';
import { menuColumns } from '../menus/service.ts';
import { pageColumns } from '../pages/pages.ts';
import { postTypeColumns } from '../post-types/post-types.ts';
import { tagColumns } from '../tags/tags.ts';
import { inLanguage } from '../translations/fields.ts';
import { siteLanguage } from './posts.ts';
import { customFieldsMap, websiteFieldGroups } from './present.ts';
import { siteReads } from './site.ts';

const LanguageQuery = z.object({ language: Language.optional() });

/** What a website shows about itself: name, SEO, languages and post addresses. Members and keys stay out. */
const site = siteReads
  .route({ method: 'GET', path: '/site', summary: 'The website' })
  .handler(({ context: { website } }) => {
    const { orgId: _o, memberIds: _m, accessPolicy: _a, createdBy: _c, ...shown } = website;

    return shown;
  });

const withFields = async <
  T extends { id: string; customFieldsData: { field: string; value: unknown }[] },
>(
  tx: Tx,
  website: Website,
  kind: 'page' | 'category',
  rows: T[],
) => {
  const groups = await websiteFieldGroups(tx, website.id);

  return rows.map((row) => ({
    ...row,
    customFieldsMap: customFieldsMap(groups, { id: row.id, kind }, row.customFieldsData),
  }));
};

/** Active categories; `parentId` builds the tree. */
const categoryList = siteReads
  .route({ method: 'GET', path: '/categories', summary: 'Categories' })
  .input(LanguageQuery)
  .handler(async ({ input, context: { tx, website } }) => {
    const language = siteLanguage(website, input.language);
    const rows = await tx
      .select(categoryColumns)
      .from(categories)
      .where(and(eq(categories.websiteId, website.id), eq(categories.status, 'active')))
      .orderBy(asc(categories.name));

    return withFields(
      tx,
      website,
      'category',
      await inLanguage(tx, 'category', rows, language, website.language),
    );
  });

const byIdOrSlug = (table: typeof categories | typeof pages, key: string) =>
  or(eq(table.id, key), eq(table.slug, key));

const category = siteReads
  .route({ method: 'GET', path: '/categories/{key}', summary: 'One category, by id or slug' })
  .input(LanguageQuery.extend({ key: z.string().min(1).max(500) }))
  .handler(async ({ input, context: { tx, website } }) => {
    const language = siteLanguage(website, input.language);
    const rows = await tx
      .select(categoryColumns)
      .from(categories)
      .where(
        and(
          eq(categories.websiteId, website.id),
          eq(categories.status, 'active'),
          byIdOrSlug(categories, input.key),
        ),
      );

    if (!rows.length) throw new ORPCError('NOT_FOUND', { message: 'No such category' });

    const [found] = await withFields(
      tx,
      website,
      'category',
      await inLanguage(tx, 'category', rows.slice(0, 1), language, website.language),
    );

    if (!found) throw new ORPCError('NOT_FOUND', { message: 'No such category' });

    return found;
  });

const tagList = siteReads
  .route({ method: 'GET', path: '/tags', summary: 'Tags' })
  .input(LanguageQuery)
  .handler(async ({ input, context: { tx, website } }) => {
    const language = siteLanguage(website, input.language);
    const rows = await tx
      .select(tagColumns)
      .from(tags)
      .where(eq(tags.websiteId, website.id))
      .orderBy(asc(tags.name));

    return inLanguage(tx, 'tag', rows, language, website.language);
  });

const pageList = siteReads
  .route({ method: 'GET', path: '/pages', summary: 'Pages' })
  .input(LanguageQuery)
  .handler(async ({ input, context: { tx, website } }) => {
    const language = siteLanguage(website, input.language);
    const rows = await tx
      .select(pageColumns)
      .from(pages)
      .where(eq(pages.websiteId, website.id))
      .orderBy(desc(pages.createdAt));

    return withFields(
      tx,
      website,
      'page',
      await inLanguage(tx, 'page', rows, language, website.language),
    );
  });

const page = siteReads
  .route({ method: 'GET', path: '/pages/{key}', summary: 'One page, by id or slug' })
  .input(LanguageQuery.extend({ key: z.string().min(1).max(500) }))
  .handler(async ({ input, context: { tx, website } }) => {
    const language = siteLanguage(website, input.language);
    const rows = await tx
      .select(pageColumns)
      .from(pages)
      .where(and(eq(pages.websiteId, website.id), byIdOrSlug(pages, input.key)));

    if (!rows.length) throw new ORPCError('NOT_FOUND', { message: 'No such page' });

    const [found] = await withFields(
      tx,
      website,
      'page',
      await inLanguage(tx, 'page', rows.slice(0, 1), language, website.language),
    );

    if (!found) throw new ORPCError('NOT_FOUND', { message: 'No such page' });

    return found;
  });

/** Menu entries in order, each with its address; `parentId` builds submenus. */
const menuList = siteReads
  .route({ method: 'GET', path: '/menus', summary: 'Menu entries' })
  .input(LanguageQuery.extend({ kind: z.string().trim().max(100).optional() }))
  .handler(async ({ input, context: { tx, website } }) => {
    const language = siteLanguage(website, input.language);
    const rows = await tx
      .select(menuColumns)
      .from(menuItems)
      .where(
        and(
          eq(menuItems.websiteId, website.id),
          input.kind ? eq(menuItems.kind, input.kind) : undefined,
        ),
      )
      .orderBy(asc(menuItems.order), asc(menuItems.createdAt));

    return withLinks(tx, website, await inLanguage(tx, 'menu', rows, language, website.language));
  });

const postTypeList = siteReads
  .route({ method: 'GET', path: '/post-types', summary: 'Post types' })
  .handler(({ context: { tx, website } }) =>
    tx
      .select(postTypeColumns)
      .from(postTypes)
      .where(and(eq(postTypes.websiteId, website.id), eq(postTypes.isActive, true)))
      .orderBy(asc(postTypes.label)),
  );

const fieldGroupList = siteReads
  .route({ method: 'GET', path: '/field-groups', summary: 'Custom field groups' })
  .input(
    z.object({
      postType: z.string().max(100).optional(),
      pageId: z.string().max(100).optional(),
      categoryId: z.string().max(100).optional(),
      postId: z.string().max(100).optional(),
    }),
  )
  .handler(async ({ input, context: { tx, website } }) => {
    const groups = await websiteFieldGroups(tx, website.id);
    const typeId = input.postType
      ? ((
          await tx
            .select({ id: postTypes.id })
            .from(postTypes)
            .where(and(eq(postTypes.websiteId, website.id), eq(postTypes.code, input.postType)))
        )[0]?.id ?? input.postType)
      : undefined;

    return groups
      .filter(
        (group) =>
          (!typeId || group.postTypeIds.includes(typeId)) &&
          (!input.pageId || group.pageIds.includes(input.pageId)) &&
          (!input.categoryId || group.categoryIds.includes(input.categoryId)) &&
          (!input.postId || group.postIds.includes(input.postId)),
      )
      .toSorted((a, b) => a.order - b.order)
      .map(({ orgId: _o, ...group }) => group);
  });

export const publicStructure = {
  site,
  categoryList,
  category,
  tagList,
  pageList,
  page,
  menuList,
  postTypeList,
  fieldGroupList,
};
