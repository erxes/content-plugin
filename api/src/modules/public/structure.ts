import { ORPCError } from '@orpc/server';
import { and, asc, desc, eq, or } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import type { RuleParam } from '#/db/enums.ts';
import { menuItems, pages } from '#/db/schema/pages.ts';
import { categories, postTypes, tags } from '#/db/schema/posts.ts';
import type { FieldGroupRules } from '#/db/schema/shapes.ts';
import type { Website } from '../access.ts';
import { Category, categoryColumns } from '../categories/categories.ts';
import { FieldGroup } from '../field-groups/field-groups.ts';
import { Language } from '../inputs.ts';
import { withLinks } from '../menus/links.ts';
import { MenuItem, menuColumns } from '../menus/service.ts';
import { Translated } from '../outputs.ts';
import { Page, pageColumns } from '../pages/pages.ts';
import { PostType, postTypeColumns } from '../post-types/post-types.ts';
import { Tag, tagColumns } from '../tags/tags.ts';
import { inLanguage } from '../translations/fields.ts';
import { live } from '../trash/live.ts';
import { WebsiteRow } from '../websites/websites.ts';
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
  T extends {
    id: string;
    parentId: string | null;
    customFieldsData: { field: string; value: unknown }[];
  },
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
      { kind, id: row.id, parentId: row.parentId },
      row.customFieldsData,
    ),
  }));
};

/** Active categories; `parentId` builds the tree. */
const categoryList = siteReads
  .route({ method: 'GET', path: '/categories', summary: 'Categories' })
  .input(LanguageQuery)
  .output(z.array(PublicCategory))
  .handler(async ({ input, context: { tx, website } }) => {
    const language = siteLanguage(website, input.language);

    const rows = await tx
      .select(categoryColumns)
      .from(categories)
      .where(
        and(
          eq(categories.websiteId, website.id),
          eq(categories.status, 'active'),
          live(categories),
        ),
      )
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
          live(categories),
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
  .output(z.array(Tag.extend(Translated)))
  .handler(async ({ input, context: { tx, website } }) => {
    const language = siteLanguage(website, input.language);

    const rows = await tx
      .select(tagColumns)
      .from(tags)
      .where(and(eq(tags.websiteId, website.id), live(tags)))
      .orderBy(asc(tags.name));

    return inLanguage(tx, 'tag', rows, language, website.language);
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

const pageList = siteReads
  .route({ method: 'GET', path: '/pages', summary: 'Pages' })
  .input(LanguageQuery)
  .output(z.array(PublicPage))
  .handler(async ({ input, context: { tx, website } }) => {
    const language = siteLanguage(website, input.language);

    const rows = await tx
      .select(pageColumns)
      .from(pages)
      .where(and(eq(pages.websiteId, website.id), eq(pages.status, 'published'), live(pages)))
      .orderBy(desc(pages.createdAt));

    return presentPages(tx, website, rows, language);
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
      .where(
        and(
          eq(pages.websiteId, website.id),
          eq(pages.status, 'published'),
          live(pages),
          byIdOrSlug(pages, input.key),
        ),
      );

    if (!rows.length) throw new ORPCError('NOT_FOUND', { message: 'No such page' });

    const [found] = await presentPages(tx, website, rows.slice(0, 1), language);

    if (!found) throw new ORPCError('NOT_FOUND', { message: 'No such page' });

    return found;
  });

/** Menu entries in order, each with its address; `parentId` builds submenus. */
const menuList = siteReads
  .route({ method: 'GET', path: '/menus', summary: 'Menu entries' })
  .input(LanguageQuery.extend({ kind: z.string().trim().max(100).optional() }))
  .output(z.array(MenuItem.extend(Translated)))
  .handler(async ({ input, context: { tx, website } }) => {
    const language = siteLanguage(website, input.language);

    const rows = await tx
      .select(menuColumns)
      .from(menuItems)
      .where(
        and(
          eq(menuItems.websiteId, website.id),
          live(menuItems),
          input.kind ? eq(menuItems.kind, input.kind) : undefined,
        ),
      )
      .orderBy(asc(menuItems.order), asc(menuItems.createdAt));

    return withLinks(
      tx,
      website,
      await inLanguage(tx, 'menu', rows, language, website.language),
      language,
    );
  });

const postTypeList = siteReads
  .route({ method: 'GET', path: '/post-types', summary: 'Post types' })
  .output(z.array(PostType))
  .handler(({ context: { tx, website } }) =>
    tx
      .select(postTypeColumns)
      .from(postTypes)
      .where(and(eq(postTypes.websiteId, website.id), eq(postTypes.isActive, true)))
      .orderBy(asc(postTypes.label)),
  );

/** Whether the rules name `value` with an `is` rule on one of `params`; anything does without one. */
const names = (rules: FieldGroupRules, params: RuleParam[], value: string | undefined) =>
  value === undefined ||
  rules.some((group) =>
    group.some(
      (rule) => rule.operator === 'is' && params.includes(rule.param) && rule.value === value,
    ),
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
  .output(z.array(FieldGroup))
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
          names(group.rules, ['postType'], typeId) &&
          names(group.rules, ['page'], input.pageId) &&
          names(group.rules, ['postCategory', 'category'], input.categoryId) &&
          names(group.rules, ['post'], input.postId),
      )
      .toSorted((a, b) => a.order - b.order);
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
