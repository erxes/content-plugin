import { sql } from 'drizzle-orm';
import { foreignKey, index, text } from 'drizzle-orm/pg-core';
import { createdAt, id, orgId, updatedAt, websiteId } from '../columns.ts';
import { COMMENT_STATUSES, COMMENTER_KINDS } from '../enums.ts';
import { table } from '../table.ts';
import { posts } from './posts.ts';

/**
 * A comment on a post, or a reply to one (`parentId`, one level deep). Plain text. Deleting the
 * post or the comment above deletes it.
 */
export const comments = table(
  'comments',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    postId: text().notNull(),
    parentId: text(),
    authorKind: text({ enum: COMMENTER_KINDS }).notNull(),
    /** The customer or member; null for a guest, and for a customer deleted since. */
    authorId: text(),
    authorName: text().notNull(),
    /** A guest's, for moderators only; the website API never sends it. */
    authorEmail: text().notNull().default(''),
    content: text().notNull(),
    status: text({ enum: COMMENT_STATUSES }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({
      name: 'content_comments_post_fkey',
      columns: [t.orgId, t.postId],
      foreignColumns: [posts.orgId, posts.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'content_comments_parent_fkey',
      columns: [t.parentId],
      foreignColumns: [t.id],
    }).onDelete('cascade'),
    /** A post's comments as its page shows them. */
    index('content_comments_post_idx').on(t.orgId, t.postId, t.status, t.createdAt.desc()),
    index('content_comments_parent_idx')
      .on(t.orgId, t.parentId)
      .where(sql`${t.parentId} is not null`),
    /** The moderators' list. */
    index('content_comments_website_idx').on(
      t.orgId,
      t.websiteId,
      t.status,
      t.createdAt.desc(),
      t.id.desc(),
    ),
    index('content_comments_author_idx').on(t.orgId, t.authorId),
  ],
);
