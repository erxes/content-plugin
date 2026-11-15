import {
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { createdAt, emptyTextArray, id, orgId, updatedAt, websiteId } from '../columns.ts';
import { POST_STATUSES, REACTIONS } from '../enums.ts';
import { table } from '../table.ts';
import type { Attachment, PdfAttachment } from './types.ts';
import { websiteRef } from './website-ref.ts';

export const KB_TOPIC_SLUG_INDEX = 'content_kb_topics_website_slug_key';

/**
 * A knowledge base on a website, such as "Help center" or "Developer docs".
 * Its categories nest; every article sits in one category.
 */
export const kbTopics = table(
  'kb_topics',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    title: text().notNull(),
    slug: text().notNull(),
    description: text().notNull().default(''),
    /** The accent websites draw the topic in, such as `#4f46e5`. */
    color: text().notNull().default(''),
    backgroundImage: jsonb().$type<Attachment>(),
    order: integer().notNull().default(0),
    createdBy: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('content_kb_topics_org_id_key').on(t.orgId, t.id),
    websiteRef('content_kb_topics_website_fkey', t),
    uniqueIndex(KB_TOPIC_SLUG_INDEX).on(t.orgId, t.websiteId, t.slug),
  ],
);

export const KB_CATEGORY_SLUG_INDEX = 'content_kb_categories_website_slug_key';

/** A section of a topic; `parentId` nests it under another category of the same topic. */
export const kbCategories = table(
  'kb_categories',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    topicId: text().notNull(),
    parentId: text(),
    title: text().notNull(),
    slug: text().notNull(),
    description: text().notNull().default(''),
    /** A Tabler icon name, such as `IconRocket`. */
    icon: text().notNull().default(''),
    order: integer().notNull().default(0),
    createdBy: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('content_kb_categories_org_id_key').on(t.orgId, t.id),
    websiteRef('content_kb_categories_website_fkey', t),
    foreignKey({
      name: 'content_kb_categories_topic_fkey',
      columns: [t.orgId, t.topicId],
      foreignColumns: [kbTopics.orgId, kbTopics.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'content_kb_categories_parent_fkey',
      columns: [t.orgId, t.parentId],
      foreignColumns: [t.orgId, t.id],
    }),
    uniqueIndex(KB_CATEGORY_SLUG_INDEX).on(t.orgId, t.websiteId, t.slug),
    index('content_kb_categories_topic_idx').on(t.orgId, t.topicId, t.order),
  ],
);

export const KB_ARTICLE_SLUG_INDEX = 'content_kb_articles_website_slug_key';

/**
 * An article in a category. Title, summary and content are in the website's
 * default language; translations hold the rest. A private article shows on
 * the website only to signed-in customers.
 */
export const kbArticles = table(
  'kb_articles',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    topicId: text().notNull(),
    categoryId: text().notNull(),
    title: text().notNull(),
    slug: text().notNull(),
    summary: text().notNull().default(''),
    content: text().notNull().default(''),
    status: text({ enum: POST_STATUSES }).notNull().default('draft'),
    isPrivate: boolean().notNull().default(false),
    /** A scheduled article goes live at this time. */
    scheduledAt: timestamp({ withTimezone: true }),
    publishedAt: timestamp({ withTimezone: true }),
    publishedBy: text(),
    /** The reactions readers may leave; none turns reactions off. */
    reactions: text({ enum: REACTIONS }).array().notNull().default(emptyTextArray),
    reactionCounts: jsonb()
      .$type<Partial<Record<(typeof REACTIONS)[number], number>>>()
      .notNull()
      .default({}),
    viewCount: integer().notNull().default(0),
    thumbnail: jsonb().$type<Attachment>(),
    attachments: jsonb().$type<Attachment[]>().notNull().default([]),
    pdfAttachment: jsonb().$type<PdfAttachment>(),
    createdBy: text(),
    updatedBy: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_kb_articles_website_fkey', t),
    foreignKey({
      name: 'content_kb_articles_topic_fkey',
      columns: [t.orgId, t.topicId],
      foreignColumns: [kbTopics.orgId, kbTopics.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'content_kb_articles_category_fkey',
      columns: [t.orgId, t.categoryId],
      foreignColumns: [kbCategories.orgId, kbCategories.id],
    }),
    uniqueIndex(KB_ARTICLE_SLUG_INDEX).on(t.orgId, t.websiteId, t.slug),
    index('content_kb_articles_topic_updated_idx').on(
      t.orgId,
      t.topicId,
      t.updatedAt.desc(),
      t.id.desc(),
    ),
    index('content_kb_articles_category_idx').on(t.orgId, t.categoryId),
  ],
);
