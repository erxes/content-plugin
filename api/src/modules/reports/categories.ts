import { and, eq, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { categories, posts } from '#/db/schema/posts.ts';
import { live } from '../trash/live.ts';
import { isPublishedIn, onWebsite, postViewsIn, publishedIn, type ReportScope } from './scope.ts';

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
 * row; a post in two categories counts in both. Most read first; a category no post went live in is
 * left out.
 *
 * Each post's categories are unnested once and grouped, and only posts that went live or were
 * read in the range take part: joining every category to every post through `= any(...)` read
 * the whole website once per category (a minute on 240,000 posts).
 */
export const categoriesReport = async (
  scope: ReportScope,
): Promise<z.infer<typeof CategoryRow>[]> => {
  const { join, views } = postViewsIn(scope);

  const perPost = scope.tx
    .select({
      // A category listed twice on a post counts once.
      categoryId: sql<string>`unnest(array(select distinct unnest(${posts.categoryIds})))`.as(
        'category_id',
      ),
      published: sql<number>`coalesce((${isPublishedIn(scope)})::int, 0)`.as('published'),
      views: sql<number>`${views}`.as('views'),
    })
    .from(posts)
    .$dynamic();

  const totals = {
    published: publishedIn(scope),
    views: sql<number>`coalesce(sum(${views}), 0)`.mapWith(Number),
  };

  const none = scope.tx.select(totals).from(posts).$dynamic();

  if (join) {
    perPost.leftJoin(join, eq(join.postId, posts.id));
    none.leftJoin(join, eq(join.postId, posts.id));
  }

  const counted = perPost
    .where(and(onWebsite(scope), or(isPublishedIn(scope), sql`${views} > 0`)))
    .as('per_post');

  const [named, figures, [uncategorized]] = await Promise.all([
    scope.tx
      .select({ id: categories.id, name: categories.name })
      .from(categories)
      .where(
        and(
          eq(categories.websiteId, scope.websiteId),
          live(categories),
          // A member limited to some categories gets a row for each of theirs only.
          scope.allowed ? inArray(categories.id, [...scope.allowed]) : undefined,
        ),
      ),
    scope.tx
      .select({
        id: counted.categoryId,
        published: sql<number>`sum(${counted.published})`.mapWith(Number),
        views: sql<number>`sum(${counted.views})`.mapWith(Number),
      })
      .from(counted)
      .groupBy(counted.categoryId),
    none.where(and(onWebsite(scope), sql`cardinality(${posts.categoryIds}) = 0`)),
  ]);

  const byCategory = new Map(figures.map((row) => [row.id, row]));

  const rows = named.map((category) => ({
    ...category,
    published: byCategory.get(category.id)?.published ?? 0,
    views: byCategory.get(category.id)?.views ?? 0,
  }));

  // A category nothing went live in is left out, though its older posts were read; so are the
  // posts in none. A writer's report keeps the categories they published in.
  return [...rows, ...(uncategorized ? [{ id: null, name: null, ...uncategorized }] : [])]
    .filter((row) => row.published > 0)
    .toSorted((a, b) => b.views - a.views || b.published - a.published);
};
