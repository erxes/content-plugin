import { and, desc, eq, gt, gte, inArray, lte, sum } from 'drizzle-orm';
import { z } from 'zod';
import { AUTHOR_KINDS } from '#/db/enums.ts';
import { postViews, posts } from '#/db/schema/posts.ts';
import { addDays } from '../overview/views.ts';
import { onWebsite, postViewsIn, type ReportScope } from './scope.ts';

/** Days each post's trend covers, ending on the range's last day. */
const TREND_DAYS = 14;

/** Posts the report lists. */
const LISTED = 10;

export const TopPost = z.object({
  id: z.string(),
  title: z.string(),
  publishedAt: z.date().nullable(),
  authorKind: z.enum(AUTHOR_KINDS),
  authorId: z.string().nullable(),
  authorName: z.string().nullable(),
  /** Views in the range. */
  views: z.number(),
  /** Views on each of the range's last 14 days, oldest first. */
  trend: z.array(z.number()),
});

/** The range's most read posts, with each one's views day by day over its last two weeks. */
export const topPostsReport = async (scope: ReportScope): Promise<z.infer<typeof TopPost>[]> => {
  const { join, views } = postViewsIn(scope);

  const query = scope.tx
    .select({
      id: posts.id,
      title: posts.title,
      publishedAt: posts.publishedAt,
      authorKind: posts.authorKind,
      authorId: posts.authorId,
      authorName: posts.authorName,
      views: views.mapWith(Number),
    })
    .from(posts)
    .$dynamic();

  if (join) query.leftJoin(join, eq(join.postId, posts.id));

  const top = await query
    .where(and(onWebsite(scope), gt(views, 0)))
    .orderBy(desc(views), desc(posts.id))
    .limit(LISTED);

  if (!top.length) return [];

  const first = addDays(scope.viewsTo, 1 - TREND_DAYS);
  const days = Array.from({ length: TREND_DAYS }, (_, index) => addDays(first, index));

  const daily = await scope.tx
    .select({
      postId: postViews.postId,
      day: postViews.day,
      views: sum(postViews.count).mapWith(Number),
    })
    .from(postViews)
    .where(
      and(
        inArray(
          postViews.postId,
          top.map((post) => post.id),
        ),
        gte(postViews.day, first),
        lte(postViews.day, scope.viewsTo),
      ),
    )
    .groupBy(postViews.postId, postViews.day);

  const viewsOn = new Map(daily.map((row) => [`${row.postId}:${row.day}`, row.views]));

  return top.map((post) => ({
    ...post,
    trend: days.map((day) => viewsOn.get(`${post.id}:${day}`) ?? 0),
  }));
};
