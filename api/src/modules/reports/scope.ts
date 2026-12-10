import { and, eq, gte, lte, sql, sum } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import { postViews, posts } from '#/db/schema/posts.ts';
import { keptSince, utcDay } from '../overview/views.ts';

/** One website's reports over a range: all time without `from`. */
export interface ReportScope {
  tx: Tx;
  websiteId: string;
  /** The range's start; null since the website started. */
  from: Date | null;
  to: Date;
  /** The first day views are counted from: the range's, or the first one still kept. */
  viewsFrom: string | null;
  viewsTo: string;
}

export const reportScope = (
  tx: Tx,
  websiteId: string,
  from: Date | null,
  to: Date,
): ReportScope => {
  const kept = keptSince(new Date());

  return {
    tx,
    websiteId,
    from,
    to,
    viewsFrom: from ? (utcDay(from) < kept ? kept : utcDay(from)) : null,
    viewsTo: utcDay(to),
  };
};

/** The website's posts that first went live in the range. */
export const publishedIn = ({ from, to }: ReportScope) =>
  sql<number>`count(*) filter (where ${and(
    from ? gte(posts.publishedAt, from) : undefined,
    lte(posts.publishedAt, to),
  )})`.mapWith(Number);

/**
 * Each post's views in the range, to join to the posts: the daily counts still kept, or each
 * post's running total for all time.
 */
export const postViewsIn = (scope: ReportScope) => {
  if (!scope.viewsFrom) return { join: null, views: sql<number>`${posts.viewCount}` };

  const join = scope.tx
    .select({ postId: postViews.postId, views: sum(postViews.count).mapWith(Number).as('views') })
    .from(postViews)
    .where(and(gte(postViews.day, scope.viewsFrom), lte(postViews.day, scope.viewsTo)))
    .groupBy(postViews.postId)
    .as('range_views');

  return { join, views: sql<number>`coalesce(${join.views}, 0)` };
};

export const onWebsite = (scope: ReportScope) => eq(posts.websiteId, scope.websiteId);
