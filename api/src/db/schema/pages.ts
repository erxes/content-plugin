import { foreignKey, integer, jsonb, text, boolean, uniqueIndex, index } from 'drizzle-orm/pg-core';
import { createdAt, emptyTextArray, id, orgId, updatedAt, websiteId } from '../columns.ts';
import { MENU_LINK_TYPES } from '../enums.ts';
import { table } from '../table.ts';
import { mediaColumns } from './posts.ts';
import type { Field, PageItem } from './types.ts';
import { websiteRef } from './website-ref.ts';

export const PAGE_SLUG_INDEX = 'content_pages_website_slug_key';

export const pages = table(
  'pages',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    parentId: text(),
    name: text().notNull(),
    slug: text().notNull(),
    description: text().notNull().default(''),
    content: text().notNull().default(''),
    layout: text().notNull().default(''),
    status: text().notNull().default(''),
    coverImage: text().notNull().default(''),
    pageItems: jsonb().$type<PageItem[]>().notNull().default([]),
    ...mediaColumns(),
    createdBy: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_pages_website_fkey', t),
    foreignKey({
      name: 'content_pages_parent_fkey',
      columns: [t.parentId],
      foreignColumns: [t.id],
    }).onDelete('set null'),
    uniqueIndex(PAGE_SLUG_INDEX).on(t.orgId, t.websiteId, t.slug),
    /** Page lists page newest first (`pages.list`, the website API). */
    index('content_pages_website_created_idx').on(
      t.orgId,
      t.websiteId,
      t.createdAt.desc(),
      t.id.desc(),
    ),
  ],
);

/**
 * A menu entry. `kind` names the menu (`main`, `footer`…). A link to a page,
 * post, category or tag keeps its id; its address is worked out when read,
 * so renaming the target never breaks the menu.
 */
export const menuItems = table(
  'menu_items',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    parentId: text(),
    kind: text().notNull(),
    label: text().notNull(),
    linkType: text({ enum: MENU_LINK_TYPES }).notNull().default('url'),
    /** The linked page, post, category or tag. */
    targetId: text(),
    url: text().notNull().default(''),
    icon: text().notNull().default(''),
    order: integer().notNull(),
    openInNewTab: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_menu_items_website_fkey', t),
    foreignKey({
      name: 'content_menu_items_parent_fkey',
      columns: [t.parentId],
      foreignColumns: [t.id],
    }).onDelete('cascade'),
    index('content_menu_items_website_kind_idx').on(t.orgId, t.websiteId, t.kind, t.order),
  ],
);

export const FIELD_GROUP_CODE_INDEX = 'content_field_groups_website_code_key';

/**
 * Custom fields for a website's posts, pages and categories. A group shows on
 * the post types it lists (`post`, `page`, `category` or a website type's id)
 * and on the single pages, categories and posts it lists.
 */
export const fieldGroups = table(
  'field_groups',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    parentId: text(),
    label: text().notNull(),
    code: text().notNull(),
    order: integer().notNull(),
    postTypeIds: text().array().notNull().default(emptyTextArray),
    pageIds: text().array().notNull().default(emptyTextArray),
    categoryIds: text().array().notNull().default(emptyTextArray),
    postIds: text().array().notNull().default(emptyTextArray),
    fields: jsonb().$type<Field[]>().notNull().default([]),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_field_groups_website_fkey', t),
    uniqueIndex(FIELD_GROUP_CODE_INDEX).on(t.orgId, t.websiteId, t.code),
  ],
);
