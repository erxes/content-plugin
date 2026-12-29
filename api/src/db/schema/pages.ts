import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import {
  createdAt,
  emptyTextArray,
  id,
  orgId,
  trashColumns,
  trashIndex,
  updatedAt,
  websiteId,
} from '../columns.ts';
import { MENU_LINK_TYPES, PAGE_STATUSES } from '../enums.ts';
import { table } from '../table.ts';
import { mediaColumns, seoColumns } from './posts.ts';
import type { Field, FieldGroupRules, PageItem } from './shapes.ts';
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
    status: text({ enum: PAGE_STATUSES }).notNull().default('draft'),
    coverImage: text().notNull().default(''),
    pageItems: jsonb().$type<PageItem[]>().notNull().default([]),
    ...mediaColumns(),
    ...seoColumns(),
    createdBy: text(),
    ...trashColumns(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_pages_website_fkey', t),
    uniqueIndex('content_pages_org_id_key').on(t.orgId, t.id),
    trashIndex('content_pages_trash_idx', t),
    foreignKey({
      name: 'content_pages_parent_fkey',
      columns: [t.parentId],
      foreignColumns: [t.id],
    }).onDelete('set null'),
    uniqueIndex(PAGE_SLUG_INDEX).on(t.orgId, t.websiteId, t.slug),
    check('content_pages_status_check', sql`${t.status} in ('draft', 'published')`),
  ],
);

export const MENU_CODE_INDEX = 'content_menus_website_code_key';

/**
 * A website's menu, such as its main or footer menu. Websites ask for a menu's entries by its
 * `code`; members see its `name`.
 */
export const menus = table(
  'menus',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    name: text().notNull(),
    code: text().notNull(),
    order: integer().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_menus_website_fkey', t),
    uniqueIndex(MENU_CODE_INDEX).on(t.orgId, t.websiteId, t.code),
  ],
);

/**
 * A menu entry. `kind` is its menu's `code`: renaming the code moves its entries with it, and
 * deleting the menu deletes them. A link to a page, post, tag or categories keeps their ids; its
 * address is worked out when read, so renaming a target never breaks the menu.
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
    /** The linked page, post or tag, or one or more categories, in order. */
    targetIds: text().array().notNull().default(emptyTextArray),
    /** Retired: `targetIds` replaced it. Nothing reads or writes it. */
    retiredTargetId: text('target_id'),
    url: text().notNull().default(''),
    icon: text().notNull().default(''),
    order: integer().notNull(),
    openInNewTab: boolean().notNull().default(false),
    /** An entry trashed with the one above it shares its `deletedAt`, and comes back with it. */
    ...trashColumns(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_menu_items_website_fkey', t),
    trashIndex('content_menu_items_trash_idx', t),
    foreignKey({
      name: 'content_menu_items_menu_fkey',
      columns: [t.orgId, t.websiteId, t.kind],
      foreignColumns: [menus.orgId, menus.websiteId, menus.code],
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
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
    /** Retired: where it showed before `rules`, which migration 0043 made from them. */
    postTypeIds: text().array().notNull().default(emptyTextArray),
    pageIds: text().array().notNull().default(emptyTextArray),
    categoryIds: text().array().notNull().default(emptyTextArray),
    postIds: text().array().notNull().default(emptyTextArray),
    rules: jsonb().$type<FieldGroupRules>().notNull().default([]),
    /**
     * The post types its `is` rules name, kept by Postgres from `rules` (migration 0043's
     * `content_rule_values`), so the list filters by post type without reading every rule.
     */
    shownPostTypes: text()
      .array()
      .notNull()
      .generatedAlwaysAs(sql`content_rule_values(rules, 'postType')`),
    fields: jsonb().$type<Field[]>().notNull().default([]),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_field_groups_website_fkey', t),
    uniqueIndex(FIELD_GROUP_CODE_INDEX).on(t.orgId, t.websiteId, t.code),
  ],
);
