import { type Column, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  customType,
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
import {
  AUTHOR_KINDS,
  CATEGORY_STATUSES,
  POST_STAGES,
  POST_STATUSES,
  REACTIONS,
} from '../enums.ts';
import { table } from '../table.ts';
import { joinedText, namesFiles } from './references.ts';
import type { Attachment, CustomFieldValue, PdfAttachment } from './shapes.ts';
import { websiteRef } from './website-ref.ts';

/** What search engines and shares read of a post, page or category. */
export const seoColumns = () => ({
  /** Empty: search engines and shares read the title. */
  seoTitle: text().notNull().default(''),
  /** Empty: they read the excerpt or description. */
  seoDescription: text().notNull().default(''),
  /** The words it is about, for search engines; none leaves the keywords out. */
  seoKeywords: text().array().notNull().default(emptyTextArray),
  /** The picture a share shows; null: the thumbnail. */
  seoImage: jsonb().$type<Attachment>(),
});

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

const POST_REFERENCE_COLUMNS = [
  'thumbnail',
  'images',
  'video',
  'audio',
  'documents',
  'attachments',
  'pdfAttachment',
  'seoImage',
  'customFieldsData',
  'videoUrl',
] as const;

type PostReferenceColumns = Record<(typeof POST_REFERENCE_COLUMNS)[number], Column>;

/**
 * What a post names besides its body, as one text: its media, SEO image, video link and custom
 * fields. Websites may open a core file or product only while published content names it.
 */
export const postReferences = (t: PostReferenceColumns) =>
  joinedText(POST_REFERENCE_COLUMNS.map((name) => t[name]));

export const POST_SLUG_INDEX = 'content_posts_website_slug_key';

/**
 * A post, or a record of one of the website's own post types (`type` is
 * `post` or a `content_post_types` code). Title, content, excerpt and custom
 * fields are in the website's default language; translations hold the rest.
 */
/** Postgres's `tsvector`, for the generated search column. */
const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' });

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
    /** The author's name from the system a post was imported from, whose authors are not members. */
    authorName: text(),
    featured: boolean().notNull().default(false),
    /** Off: the website's watermark leaves the thumbnail as it is. */
    thumbnailWatermark: boolean().notNull().default(true),
    /** The core files of images in the body or gallery the website's watermark leaves as they are. */
    watermarkOff: text().array().notNull().default(emptyTextArray),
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
    /** When a writer asked an editor to publish the draft; null once an editor decides. */
    reviewRequestedAt: timestamp({ withTimezone: true }),
    /** The team member who asked for the review, told of the editor's decision. */
    reviewRequestedBy: text(),
    /** The editor the writer sent it to, who alone sees it waiting; null: any editor. */
    reviewerId: text(),
    /** When the editor took it on; null until then and once the review ends. */
    reviewAcceptedAt: timestamp({ withTimezone: true }),
    /** When it was first sent to an editor; kept after the review ends. */
    firstSentAt: timestamp({ withTimezone: true }),
    /** What the editor asked to change when sending the draft back; empty otherwise. */
    reviewNote: text().notNull().default(''),
    ...seoColumns(),
    /** Off: visitors can't add comments to it; the ones it has stay. */
    commentsOpen: boolean().notNull().default(true),
    viewCount: integer().notNull().default(0),
    /**
     * The reactions visitors may leave: null takes the website's `postReactions`, an empty list
     * turns them off. A new column, so turning it on did not rewrite every imported post.
     */
    reactions: text('own_reactions', { enum: REACTIONS }).array(),
    /** Retired: `reactions` (`own_reactions`) replaced it. Nothing reads or writes it. */
    retiredReactions: text('reactions', { enum: REACTIONS })
      .array()
      .notNull()
      .default(emptyTextArray),
    reactionCounts: jsonb()
      .$type<Partial<Record<(typeof REACTIONS)[number], number>>>()
      .notNull()
      .default({}),
    ...mediaColumns(),
    /** It keeps its number in the Trash too. */
    ...trashColumns(),
    /** Worked out by Postgres from the columns above, so it is never written apart from them. */
    /**
     * The post's words for search (`posts/query.ts`): title, slug, excerpt and the content without
     * its tags, as Postgres's `simple` dictionary splits them. Worked out by Postgres on every
     * write; never sent out.
     */
    searchVector: tsvector().generatedAlwaysAs(
      sql`to_tsvector('simple'::regconfig, coalesce(title, '') || ' ' || coalesce(slug, '') || ' ' || coalesce(excerpt, '') || ' ' || left(regexp_replace(coalesce(content, ''), '<[^>]*>', ' ', 'g'), 500000))`,
    ),
    stage: text({ enum: POST_STAGES }).generatedAlwaysAs(
      sql`case
        when deleted_at is not null then 'deleted'
        when status <> 'draft' then status
        when review_accepted_at is not null then 'accepted'
        when review_requested_at is not null then 'sent'
        when published_at is null and first_sent_at is null then 'new'
        else 'unpublished'
      end`,
    ),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('content_posts_org_id_key').on(t.orgId, t.id),
    websiteRef('content_posts_website_fkey', t),
    uniqueIndex(POST_SLUG_INDEX).on(t.orgId, t.websiteId, t.slug),
    uniqueIndex('content_posts_website_number_key').on(t.orgId, t.websiteId, t.number),
    // The migration also includes category_ids for index-only category counts.
    index('content_posts_pub_idx')
      .on(t.orgId, t.websiteId, t.status, t.publishedAt.desc().nullsLast(), t.id.desc())
      .where(sql`${t.deletedAt} is null`),
    /** The CMS list in its default order, newest published first, whatever the status. */
    index('content_posts_website_published_idx')
      // Nulls last, as `findPosts` orders: Postgres matches an index only on its nulls order.
      .on(t.orgId, t.websiteId, t.publishedAt.desc().nullsLast(), t.createdAt.desc(), t.id.desc())
      .where(sql`${t.deletedAt} is null`),
    /** The CMS list by date written, its default order: `findPosts` orders nulls last to match. */
    index('content_posts_website_created_idx').on(
      t.orgId,
      t.websiteId,
      t.createdAt.desc(),
      t.id.desc(),
    ),
    /** One author's posts, newest first: a customer's on core's panel, anyone's on the website. */
    index('content_posts_author_idx').on(t.orgId, t.authorId, t.createdAt.desc(), t.id.desc()),
    index('content_posts_categories_idx').using('gin', t.categoryIds),
    index('content_posts_tags_idx').using('gin', t.tagIds),
    /** Word search (`posts/query.ts`); core marks `@@` LEAKPROOF, so it serves under RLS. */
    index('content_posts_search_idx').using('gin', t.searchVector),
    /**
     * Searches in Chinese and Japanese, which have no spaces between words, match
     * `ilike '%word%'` on these four; with all of them indexed the planner ORs the indexes
     * instead of reading every post. `pg_trgm` is core's.
     */
    index('content_posts_title_trgm_idx').using('gin', t.title.op('gin_trgm_ops')),
    index('content_posts_slug_trgm_idx').using('gin', t.slug.op('gin_trgm_ops')),
    index('content_posts_excerpt_trgm_idx').using('gin', t.excerpt.op('gin_trgm_ops')),
    index('content_posts_content_trgm_idx').using('gin', t.content.op('gin_trgm_ops')),
    /** Which published posts name a core file (`public/published.ts`). */
    index('content_posts_files_idx')
      .using('gin', sql`${postReferences(t)} gin_trgm_ops`)
      .where(namesFiles(postReferences(t))),
    index('content_posts_due_idx')
      .on(t.orgId, t.websiteId)
      .where(sql`${t.status} = 'scheduled' or ${t.archiveAt} is not null`),
    /** The drafts waiting for an editor, oldest request first. */
    index('content_posts_review_idx')
      .on(t.orgId, t.websiteId, t.reviewRequestedAt)
      .where(sql`${t.reviewRequestedAt} is not null`),
    trashIndex('content_posts_trash_idx', t),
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
    ...seoColumns(),
    customFieldsData: jsonb().$type<CustomFieldValue[]>().notNull().default([]),
    /**
     * Posts pinned to the top of the category, in order; the rest follow by date. A pinned post
     * that leaves the category or is no longer published drops out where it is read.
     */
    pinnedPostIds: text().array().notNull().default(emptyTextArray),
    ...trashColumns(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_categories_website_fkey', t),
    trashIndex('content_categories_trash_idx', t),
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
    parentId: text(),
    name: text().notNull(),
    slug: text().notNull(),
    colorCode: text().notNull().default(''),
    createdBy: text(),
    ...trashColumns(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_tags_website_fkey', t),
    trashIndex('content_tags_trash_idx', t),
    foreignKey({
      name: 'content_tags_parent_fkey',
      columns: [t.parentId],
      foreignColumns: [t.id],
    }).onDelete('set null'),
    uniqueIndex(TAG_SLUG_INDEX).on(t.orgId, t.websiteId, t.slug),
  ],
);

/** Views per post per UTC day, kept 400 days, for "most viewed" and the overview. */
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
