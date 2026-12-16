import { and, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { categories, posts } from '#/db/schema/posts.ts';
import { live } from '../trash/live.ts';
import { onWebsite, postViewsIn, publishedIn, type ReportScope } from './scope.ts';

export const CategoryRow = z.object({
  /** Null for the posts in no category. */
  id: z.string().nullable(),
  name: z.string().nullable(),
  /** Posts in it that first went live in the range. */
  published: z.number(),
  /** Views in the range on its posts. */
  views: z.number(),
});

/**
 * Each category's posts going live and views in the range, with the posts in none as their own
 * row; a post in two categories counts in both. Most read first.
 */
export const categoriesReport = async (
  scope: ReportScope,
): Promise<z.infer<typeof CategoryRow>[]> => {
  const { join, views } = postViewsIn(scope);

  const totals = {
    published: publishedIn(scope),
    views: sql<number>`coalesce(sum(${views}), 0)`.mapWith(Number),
  };

  const named = scope.tx
    .select({ id: categories.id, name: categories.name, ...totals })
    .from(categories)
    .leftJoin(posts, and(onWebsite(scope), sql`${categories.id} = any(${posts.categoryIds})`))
    .$dynamic();

  const none = scope.tx.select(totals).from(posts).$dynamic();

  if (join) {
    named.leftJoin(join, eq(join.postId, posts.id));
    none.leftJoin(join, eq(join.postId, posts.id));
  }

  const [rows, [uncategorized]] = await Promise.all([
    named
      .where(
        and(
          eq(categories.websiteId, scope.websiteId),
          live(categories),
          // A member limited to some categories gets a row for each of theirs only.
          scope.allowed ? inArray(categories.id, [...scope.allowed]) : undefined,
        ),
      )
      .groupBy(categories.id),
    none.where(and(onWebsite(scope), sql`cardinality(${posts.categoryIds}) = 0`)),
  ]);

  return [
    ...rows,
    ...(uncategorized && (uncategorized.published > 0 || uncategorized.views > 0)
      ? [{ id: null, name: null, ...uncategorized }]
      : []),
  ].toSorted((a, b) => b.views - a.views || b.published - a.published);
};
