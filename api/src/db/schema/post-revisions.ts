import { sql } from 'drizzle-orm';
import { check, foreignKey, index, jsonb, text } from 'drizzle-orm/pg-core';
import { createdAt, id, orgId, websiteId } from '../columns.ts';
import { table } from '../table.ts';
import { pages } from './pages.ts';
import { posts } from './posts.ts';
import type { PageItem } from './shapes.ts';

/**
 * A post's or page's text in one language as a save left it: its edit history. `userId` is the
 * member who saved it; null for the text it had before its history began. A page keeps its name as
 * `title`, its description as `excerpt`, and its blocks. Deleting it deletes its versions.
 */
export const postRevisions = table(
  'post_revisions',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    /** The post, or null for a page's version. */
    postId: text(),
    pageId: text(),
    language: text().notNull(),
    title: text().notNull(),
    content: text().notNull(),
    excerpt: text().notNull(),
    seoTitle: text().notNull(),
    seoDescription: text().notNull(),
    /** A page's blocks; empty for a post. */
    pageItems: jsonb().$type<PageItem[]>().notNull().default([]),
    userId: text(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: 'content_post_revisions_post_fkey',
      columns: [t.orgId, t.postId],
      foreignColumns: [posts.orgId, posts.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'content_post_revisions_page_fkey',
      columns: [t.orgId, t.pageId],
      foreignColumns: [pages.orgId, pages.id],
    }).onDelete('cascade'),
    check('content_post_revisions_owner_check', sql`num_nonnulls(${t.postId}, ${t.pageId}) = 1`),
    index('content_post_revisions_page_idx')
      .on(t.orgId, t.pageId, t.language, t.createdAt.desc(), t.id.desc())
      .where(sql`${t.pageId} is not null`),
    index('content_post_revisions_post_idx').on(
      t.orgId,
      t.postId,
      t.language,
      t.createdAt.desc(),
      t.id.desc(),
    ),
  ],
);
