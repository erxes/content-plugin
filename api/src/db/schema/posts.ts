import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { createdAt, emptyTextArray, id, orgId, updatedAt, websiteId } from '../columns.ts';
import { AUTHOR_KINDS, CATEGORY_STATUSES, POST_STATUSES, REACTIONS } from '../enums.ts';
import { table } from '../table.ts';
import type { Attachment, CustomFieldValue, PdfAttachment } from './types.ts';
import { websiteRef } from './website-ref.ts';

/** Media columns shared by posts and pages. */
export const mediaColumns = () => ({
  thumbnail: jsonb().$type<Attachment>(),
  images: jsonb().$type<Attachment[]>().notNull().default([]),
  video: jsonb().$type<Attachment>(),
  audio: jsonb().$type<Attachment>(),
  documents: jsonb().$type<Attachment[]>().notNull().default([]),
  attachments: jsonb().$type<Attachment[]>().notNull().default([]),
  pdfAttachment: jsonb().$type<PdfAttachment>(),
  videoUrl: text().notNull().default(''),
  customFieldsData: jsonb().$type<CustomFieldValue[]>().notNull().default([]),
});

export const POST_SLUG_INDEX = 'content_posts_website_slug_key';

/**
 * A post, or a record of one of the website's own post types (`type` is
 * `post` or a `content_post_types` code). Title, content, excerpt and custom
 * fields are in the website's default language; translations hold the rest.
 */
export const posts = table(
  'posts',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    /** 1, 2, 3… per website, for addresses like `/posts/12`. */
    number: integer().notNull(),
    type: text().notNull().default('post'),
    title: text().notNull(),
    slug: text().notNull(),
    content: text().notNull().default(''),
    excerpt: text().notNull().default(''),
    status: text({ enum: POST_STATUSES }).notNull().default('draft'),
    categoryIds: text().array().notNull().default(emptyTextArray),
    tagIds: text().array().notNull().default(emptyTextArray),
    authorKind: text({ enum: AUTHOR_KINDS }).notNull().default('member'),
    authorId: text(),
    featured: boolean().notNull().default(false),
    featuredAt: timestamp({ withTimezone: true }),
    publishedAt: timestamp({ withTimezone: true }),
    /** A scheduled post goes live at this time. */
    scheduledAt: timestamp({ withTimezone: true }),
    /** A published post is archived at this time. */
    archiveAt: timestamp({ withTimezone: true }),
    /** When it first goes live, it reaches the customers who follow its website or categories. */
    notifySubscribers: boolean().notNull().default(true),
    /** When it reached them; a post reaches them once. */
    notifiedAt: timestamp({ withTimezone: true }),
    seoTitle: text().notNull().default(''),
    seoDescription: text().notNull().default(''),
    viewCount: integer().notNull().default(0),
    /** The reactions visitors may leave; none turns reactions off. */
    reactions: text({ enum: REACTIONS }).array().notNull().default(emptyTextArray),
    reactionCounts: jsonb()
      .$type<Partial<Record<(typeof REACTIONS)[number], number>>>()
      .notNull()
      .default({}),
    ...mediaColumns(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('content_posts_org_id_key').on(t.orgId, t.id),
    websiteRef('content_posts_website_fkey', t),
    uniqueIndex(POST_SLUG_INDEX).on(t.orgId, t.websiteId, t.slug),
    uniqueIndex('content_posts_website_number_key').on(t.orgId, t.websiteId, t.number),
    index('content_posts_website_created_idx').on(
      t.orgId,
      t.websiteId,
      t.createdAt.desc(),
      t.id.desc(),
    ),
    /** A website's posts by status, newest first: what its website API lists. */
    index('content_posts_website_status_created_idx').on(
      t.orgId,
      t.websiteId,
      t.status,
      t.createdAt.desc(),
      t.id.desc(),
    ),
    /** A website's published posts by publish time, for news sites' front pages. */
    index('content_posts_website_published_idx')
      .on(t.orgId, t.websiteId, t.publishedAt.desc(), t.id.desc())
      .where(sql`${t.status} = 'published'`),
    /** A customer's posts, for the section on core's customer panel. */
    index('content_posts_author_idx')
      .on(t.orgId, t.authorId, t.createdAt.desc(), t.id.desc())
      .where(sql`${t.authorKind} = 'customer'`),
    index('content_posts_categories_idx').using('gin', t.categoryIds),
    index('content_posts_tags_idx').using('gin', t.tagIds),
    /** What the schedule job publishes (`posts/schedule.ts`). */
    index('content_posts_scheduled_idx')
      .on(t.orgId, t.scheduledAt)
      .where(sql`${t.status} = 'scheduled'`),
    /** What the schedule job archives. */
    index('content_posts_archive_idx')
      .on(t.orgId, t.archiveAt)
      .where(sql`${t.status} = 'published' and ${t.archiveAt} is not null`),
    check('content_posts_number_check', sql`${t.number} > 0`),
  ],
);

export const CATEGORY_SLUG_INDEX = 'content_categories_website_slug_key';

export const categories = table(
  'categories',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    parentId: text(),
    name: text().notNull(),
    slug: text().notNull(),
    description: text().notNull().default(''),
    status: text({ enum: CATEGORY_STATUSES }).notNull().default('active'),
    customFieldsData: jsonb().$type<CustomFieldValue[]>().notNull().default([]),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_categories_website_fkey', t),
    foreignKey({
      name: 'content_categories_parent_fkey',
      columns: [t.parentId],
      foreignColumns: [t.id],
    }).onDelete('set null'),
    uniqueIndex(CATEGORY_SLUG_INDEX).on(t.orgId, t.websiteId, t.slug),
  ],
);

export const TAG_SLUG_INDEX = 'content_tags_website_slug_key';

export const tags = table(
  'tags',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    name: text().notNull(),
    slug: text().notNull(),
    colorCode: text().notNull().default(''),
    createdBy: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_tags_website_fkey', t),
    uniqueIndex(TAG_SLUG_INDEX).on(t.orgId, t.websiteId, t.slug),
    /** Tag lists page by name (`tags.list`, the website API). */
    index('content_tags_website_name_idx').on(t.orgId, t.websiteId, t.name, t.id),
  ],
);

/** Views per post per UTC day, kept 30 days, for "most viewed". */
export const postViews = table(
  'post_views',
  {
    orgId: orgId(),
    postId: text().notNull(),
    day: date({ mode: 'string' }).notNull(),
    count: integer().notNull().default(0),
  },
  (t) => [
    primaryKey({ name: 'content_post_views_pkey', columns: [t.orgId, t.postId, t.day] }),
    foreignKey({
      name: 'content_post_views_post_fkey',
      columns: [t.orgId, t.postId],
      foreignColumns: [posts.orgId, posts.id],
    }).onDelete('cascade'),
    index('content_post_views_day_idx').on(t.orgId, t.day),
  ],
);

export const POST_TYPE_CODE_INDEX = 'content_post_types_website_code_key';

/** A website's own kind of post, such as `event` or `product`. */
export const postTypes = table(
  'post_types',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    code: text().notNull(),
    label: text().notNull(),
    pluralLabel: text().notNull(),
    description: text().notNull().default(''),
    isActive: boolean().notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_post_types_website_fkey', t),
    uniqueIndex(POST_TYPE_CODE_INDEX).on(t.orgId, t.websiteId, t.code),
    check('content_post_types_code_check', sql`${t.code} ~ '^[a-zA-Z0-9_]+$'`),
  ],
);
