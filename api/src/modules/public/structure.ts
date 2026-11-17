import { cursorPageOf, listOf } from '@erxes/core-contract';
import { ORPCError } from '@orpc/server';
import { and, asc, eq, or } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { menuItems, pages } from '#/db/schema/pages.ts';
import { categories, postTypes, tags } from '#/db/schema/posts.ts';
import type { Website } from '../access.ts';
import { Category, categoryColumns } from '../categories/categories.ts';
import { FieldGroup } from '../field-groups/field-groups.ts';
import { Language } from '../inputs.ts';
import { CursorQuery, keysetPage } from '../keyset.ts';
import { withLinks } from '../menus/links.ts';
import { MenuItem, menuColumns } from '../menus/service.ts';
import { Translated } from '../outputs.ts';
import { Page, pageColumns } from '../pages/pages.ts';
import { PostType, postTypeColumns } from '../post-types/post-types.ts';
import { Tag, tagColumns } from '../tags/tags.ts';
import { inLanguage } from '../translations/fields.ts';
import { WebsiteRow } from '../websites/websites.ts';
import { LIST_MAX } from '../whole-list.ts';
import {
  PublicMedia,
  PublicSiteImages,
  withPublicMedia,
  withPublicSiteImages,
} from './file-urls.ts';
import { siteLanguage } from './posts.ts';
import { CustomFieldsMap, customFieldsMap, websiteFieldGroups } from './present.ts';
import { siteReads } from './site.ts';

const LanguageQuery = z.object({ language: Language.optional() });

const PublicCategory = Category.extend({ ...Translated, customFieldsMap: CustomFieldsMap });
const PublicPage = Page.extend({ ...Translated, customFieldsMap: CustomFieldsMap, ...PublicMedia });

/** What a website shows about itself: name, SEO, languages and post addresses. Members and keys stay out. */
const site = siteReads
  .route({ method: 'GET', path: '/site', summary: 'The website' })
  .output(
    WebsiteRow.omit({ memberIds: true, accessPolicy: true, createdBy: true }).extend(
      PublicSiteImages,
    ),
  )
  .handler(({ context: { website } }) => withPublicSiteImages(website.orgId, website));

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
    customFieldsMap: customFieldsMap(
      website.orgId,
      groups,
      { id: row.id, kind },
      row.customFieldsData,
    ),
  }));
};

/** Active categories; `parentId` builds the tree. */
const categoryList = siteReads
  .route({ method: 'GET', path: '/categories', summary: 'Categories' })
  .input(LanguageQuery)
  .output(listOf(PublicCategory))
  .handler(async ({ input, context: { tx, website } }) => {
    const language = siteLanguage(website, input.language);

    const rows = await tx
      .select(categoryColumns)
      .from(categories)
      .where(and(eq(categories.websiteId, website.id), eq(categories.status, 'active')))
      .orderBy(asc(categories.name), asc(categories.id))
      .limit(LIST_MAX);

    return {
      data: await withFields(
        tx,
        website,
        'category',
        await inLanguage(tx, 'category', rows, language, website.language),
      ),
    };
  });

const byIdOrSlug = (table: typeof categories | typeof pages, key: string) =>
  or(eq(table.id, key), eq(table.slug, key));

const category = siteReads
  .route({ method: 'GET', path: '/categories/{key}', summary: 'One category, by id or slug' })
  .input(LanguageQuery.extend({ key: z.string().min(1).max(500) }))
  .output(PublicCategory)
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

/** Tags by name, a keyset page at a time (`docs/public-api.md`): a site may have thousands. */
const tagList = siteReads
  .route({ method: 'GET', path: '/tags', summary: 'Tags' })
  .input(CursorQuery.extend(LanguageQuery.shape))
  .output(cursorPageOf(Tag.extend(Translated)).extend({ language: z.string() }))
  .handler(async ({ input, context: { tx, website } }) => {
    const language = siteLanguage(website, input.language);

    const page = await keysetPage(
      tx,
      {
        table: tags,
        id: tags.id,
        sort: tags.name,
        descending: false,
        scope: eq(tags.websiteId, website.id),
      },
      undefined,
      input,
      (where, orderBy, limit) =>
        tx
          .select(tagColumns)
          .from(tags)
          .where(where)
          .orderBy(...orderBy)
          .limit(limit),
    );

    return {
      ...page,
      language,
      data: await inLanguage(tx, 'tag', page.data, language, website.language),
    };
  });

type PageRow = Omit<typeof pages.$inferSelect, 'orgId'>;

const presentPages = async (tx: Tx, website: Website, rows: PageRow[], language: string) =>
  (
    await withFields(
      tx,
      website,
      'page',
      await inLanguage(tx, 'page', rows, language, website.language),
    )
  ).map((row) => withPublicMedia(website.orgId, row));

/** Pages, newest first, a keyset page at a time. */
const pageList = siteReads
  .route({ method: 'GET', path: '/pages', summary: 'Pages' })
  .input(CursorQuery.extend(LanguageQuery.shape))
  .output(cursorPageOf(PublicPage).extend({ language: z.string() }))
  .handler(async ({ input, context: { tx, website } }) => {
    const language = siteLanguage(website, input.language);

    const found = await keysetPage(
      tx,
      {
        table: pages,
        id: pages.id,
        sort: pages.createdAt,
        descending: true,
        scope: eq(pages.websiteId, website.id),
      },
      undefined,
      input,
      (where, orderBy, limit) =>
        tx
          .select(pageColumns)
          .from(pages)
          .where(where)
          .orderBy(...orderBy)
          .limit(limit),
    );

    return { ...found, language, data: await presentPages(tx, website, found.data, language) };
  });

const page = siteReads
  .route({ method: 'GET', path: '/pages/{key}', summary: 'One page, by id or slug' })
  .input(LanguageQuery.extend({ key: z.string().min(1).max(500) }))
  .output(PublicPage)
  .handler(async ({ input, context: { tx, website } }) => {
    const language = siteLanguage(website, input.language);

    const rows = await tx
      .select(pageColumns)
      .from(pages)
      .where(and(eq(pages.websiteId, website.id), byIdOrSlug(pages, input.key)));

    if (!rows.length) throw new ORPCError('NOT_FOUND', { message: 'No such page' });

    const [found] = await presentPages(tx, website, rows.slice(0, 1), language);

    if (!found) throw new ORPCError('NOT_FOUND', { message: 'No such page' });

    return found;
  });

/** Menu entries in order, each with its address; `parentId` builds submenus. */
const menuList = siteReads
  .route({ method: 'GET', path: '/menus', summary: 'Menu entries' })
  .input(LanguageQuery.extend({ kind: z.string().trim().max(100).optional() }))
  .output(listOf(MenuItem.extend(Translated)))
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
      .orderBy(asc(menuItems.order), asc(menuItems.createdAt))
      .limit(LIST_MAX);

    return {
      data: await withLinks(
        tx,
        website,
        await inLanguage(tx, 'menu', rows, language, website.language),
      ),
    };
  });

const postTypeList = siteReads
  .route({ method: 'GET', path: '/post-types', summary: 'Post types' })
  .output(listOf(PostType))
  .handler(async ({ context: { tx, website } }) => ({
    data: await tx
      .select(postTypeColumns)
      .from(postTypes)
      .where(and(eq(postTypes.websiteId, website.id), eq(postTypes.isActive, true)))
      .orderBy(asc(postTypes.label))
      .limit(LIST_MAX),
  }));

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
  .output(listOf(FieldGroup))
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

    return {
      data: groups
        .filter(
          (group) =>
            (!typeId || group.postTypeIds.includes(typeId)) &&
            (!input.pageId || group.pageIds.includes(input.pageId)) &&
            (!input.categoryId || group.categoryIds.includes(input.categoryId)) &&
            (!input.postId || group.postIds.includes(input.postId)),
        )
        .toSorted((a, b) => a.order - b.order),
    };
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
