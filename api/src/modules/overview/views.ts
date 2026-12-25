import { and, desc, eq, gt, gte, lte, sql, sum, type SQL } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import { postViews, posts } from '#/db/schema/posts.ts';
import { VIEW_RETENTION_DAYS } from '../posts/views.ts';

const DAY = 24 * 60 * 60 * 1000;

export const utcDay = (date: Date) => date.toISOString().slice(0, 10);

export const addDays = (day: string, days: number) =>
  utcDay(new Date(new Date(`${day}T00:00:00Z`).getTime() + days * DAY));

/** The days from one UTC day to another: 0 for the same day. */
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);

/** The first day daily views are still kept for. */
export const keptSince = (now: Date) =>
  utcDay(new Date(now.getTime() - (VIEW_RETENTION_DAYS - 1) * DAY));

export type Bucket = 'day' | 'week' | 'month';

/** Bars a chart can read: days up to a month, weeks up to about four months, then months. */
export const bucketFor = (days: number): Bucket =>
  days <= 31 ? 'day' : days <= 120 ? 'week' : 'month';

/** The day a bar of `bucket` starts on: the day, its week's Monday, or its month's first. */
const bucketStart = (day: string, bucket: Bucket) => {
  if (bucket === 'day') return day;

  if (bucket === 'month') return `${day.slice(0, 7)}-01`;

  const weekday = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;

  return addDays(day, -weekday);
};

/** The last day of a bar of `bucket` that starts on `day`. */
export const bucketEnd = (day: string, bucket: Bucket) => {
  if (bucket === 'day') return day;

  if (bucket === 'week') return addDays(day, 6);

  // A month and a few days on is in the next month, whatever the month's length.
  return addDays(`${addDays(day, 31).slice(0, 7)}-01`, -1);
};

export interface ViewScope {
  tx: Tx;
  /** The website's posts this member may see. */
  where: SQL | undefined;
}

/** Views per UTC day from `from` to `to`, both included, keyed by day. */
export const viewsByDay = async ({ tx, where }: ViewScope, from: string, to: string) => {
  const rows = await tx
    .select({ day: postViews.day, views: sum(postViews.count).mapWith(Number) })
    .from(postViews)
    .innerJoin(posts, eq(posts.id, postViews.postId))
    .where(and(where, gte(postViews.day, from), lte(postViews.day, to)))
    .groupBy(postViews.day);

  return new Map(rows.map((row) => [row.day, row.views]));
};

/** The sum of a day map's views. */
export const totalOf = (days: Map<string, number>) =>
  [...days.values()].reduce((total, views) => total + views, 0);

/** Every day's views from `from` to `to` as bars sized to fit, oldest first, none left out. */
export const seriesOf = (days: Map<string, number>, from: string, to: string) => {
  const length = daysBetween(from, to) + 1;
  const bucket = bucketFor(length);
  const bars = new Map<string, number>();

  for (let day = from; day <= to; day = addDays(day, 1)) {
    const start = bucketStart(day, bucket);

    bars.set(start, (bars.get(start) ?? 0) + (days.get(day) ?? 0));
  }

  return { bucket, bars: [...bars].map(([start, views]) => ({ from: start, views })) };
};

/** The posts read most between `from` and `to`, or of all time without `from`. */
export const mostViewedIn = async ({ tx, where }: ViewScope, from: string | null, to: string) => {
  if (!from) {
    return tx
      .select({ id: posts.id, title: posts.title, views: posts.viewCount })
      .from(posts)
      .where(and(where, gt(posts.viewCount, 0)))
      .orderBy(desc(posts.viewCount), desc(posts.id))
      .limit(5);
  }

  const views = sum(postViews.count).mapWith(Number);

  return tx
    .select({ id: posts.id, title: posts.title, views })
    .from(postViews)
    .innerJoin(posts, eq(posts.id, postViews.postId))
    .where(and(where, gte(postViews.day, from), lte(postViews.day, to)))
    .groupBy(posts.id)
    .orderBy(desc(views), desc(posts.id))
    .limit(5);
};

/** Every view the posts ever had, from their running totals. */
export const allTimeViews = async ({ tx, where }: ViewScope) => {
  const [row] = await tx
    .select({ views: sql<number>`coalesce(sum(${posts.viewCount}), 0)`.mapWith(Number) })
    .from(posts)
    .where(where);

  return row?.views ?? 0;
};
