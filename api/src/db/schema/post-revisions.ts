import { foreignKey, index, text } from 'drizzle-orm/pg-core';
import { createdAt, id, orgId, websiteId } from '../columns.ts';
import { table } from '../table.ts';
import { posts } from './posts.ts';

/**
 * A post's text in one language as a save left it: its edit history. `userId` is the member who
 * saved it; null for the text a post had before its history began. Deleting the post deletes
 * its versions.
 */
export const postRevisions = table(
  'post_revisions',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    postId: text().notNull(),
    language: text().notNull(),
    title: text().notNull(),
    content: text().notNull(),
    excerpt: text().notNull(),
    /** The default language's only; empty in another. */
    seoTitle: text().notNull(),
    seoDescription: text().notNull(),
    userId: text(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: 'content_post_revisions_post_fkey',
      columns: [t.orgId, t.postId],
      foreignColumns: [posts.orgId, posts.id],
    }).onDelete('cascade'),
    index('content_post_revisions_post_idx').on(
      t.orgId,
      t.postId,
      t.language,
      t.createdAt.desc(),
      t.id.desc(),
    ),
  ],
);
