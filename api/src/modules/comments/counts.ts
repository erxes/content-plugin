import { and, count, eq, inArray } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import { comments } from '#/db/schema/comments.ts';

/** How many comments each post shows, replies included; a post with none is missing. */
export const approvedCounts = async (tx: Tx, postIds: string[]) => {
  if (!postIds.length) return new Map<string, number>();

  const rows = await tx
    .select({ postId: comments.postId, value: count() })
    .from(comments)
    .where(and(inArray(comments.postId, postIds), eq(comments.status, 'approved')))
    .groupBy(comments.postId);

  return new Map(rows.map((row) => [row.postId, row.value]));
};
