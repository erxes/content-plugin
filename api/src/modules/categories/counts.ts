import { and, arrayOverlaps, count, eq, inArray, sql } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import { posts } from '#/db/schema/posts.ts';
import { notTrashed } from '../posts/query.ts';

/** How many posts out of Trash, in any status, are in each of the categories. */
export const postCounts = async (tx: Tx, websiteId: string, ids: string[]) => {
  if (ids.length === 0) return new Map<string, number>();

  const filed = tx
    .select({ categoryId: sql<string>`unnest(${posts.categoryIds})`.as('category_id') })
    .from(posts)
    .where(and(eq(posts.websiteId, websiteId), arrayOverlaps(posts.categoryIds, ids), notTrashed))
    .as('filed');

  const rows = await tx
    .select({ id: filed.categoryId, posts: count() })
    .from(filed)
    .where(inArray(filed.categoryId, ids))
    .groupBy(filed.categoryId);

  return new Map(rows.map((row) => [row.id, row.posts]));
};
