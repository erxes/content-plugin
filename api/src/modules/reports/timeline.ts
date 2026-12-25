import { and, count, sql } from 'drizzle-orm';
import { z } from 'zod';
import { POST_STATUSES } from '#/db/enums.ts';
import { posts } from '#/db/schema/posts.ts';
import { bucketFor } from '../overview/views.ts';
import { isPublishedIn, onWebsite, rangeEnd, type ReportScope } from './scope.ts';

const DAY = 24 * 60 * 60 * 1000;

export const ActivityReport = z.object({
  bucket: z.enum(['day', 'week', 'month']),
  /** Each day, week (from its Monday) or month of the range, oldest first, none left out. */
  bars: z.array(z.object({ from: z.string(), created: z.number(), published: z.number() })),
});

export const HeatmapCell = z.object({
  /** 1 for Monday to 7 for Sunday, in the member's time zone. */
  weekday: z.number(),
  hour: z.number(),
  posts: z.number(),
});

export const StatusRow = z.object({ status: z.enum(POST_STATUSES), posts: z.number() });

/**
 * Where the range's bars start: its first day, or for all time the first post's writing or going
 * live, whichever came first: an imported post went live on the old site long before it was
 * written here.
 */
export const startOf = async (scope: ReportScope) => {
  if (scope.from) return scope.from;

  const [row] = await scope.tx
    .select({
      first: sql<Date | null>`least(min(${posts.createdAt}), min(${posts.publishedAt}))`.mapWith(
        (value: string | Date | null) => (value === null ? null : new Date(value)),
      ),
    })
    .from(posts)
    .where(onWebsite(scope));

  return row?.first ?? scope.to;
};

/** A timestamp column as the member's wall clock shows it. */
export const localTime = (
  column: typeof posts.createdAt | typeof posts.publishedAt,
  scope: ReportScope,
) => sql`(${column} at time zone ${scope.timeZone})`;

/** Posts written and going live in each day, week or month of the range, in its time zone. */
export const activityReport = async (
  scope: ReportScope,
): Promise<z.infer<typeof ActivityReport>> => {
  const start = await startOf(scope);
  const bucket = bucketFor(Math.round((scope.to.getTime() - start.getTime()) / DAY) + 1);

  const barOf = (column: typeof posts.createdAt | typeof posts.publishedAt) =>
    sql`date_trunc(${bucket}, ${localTime(column, scope)})`;

  // Each column is counted once and grouped by its bar: a count per bar read the website's
  // posts twice for every day of the range.
  const { rows } = await scope.tx.execute<{ from: string; created: number; published: number }>(
    sql`with created as (
        select ${barOf(posts.createdAt)} as at, count(*) as n from ${posts}
        where ${onWebsite(scope)} and ${posts.createdAt} >= ${start} and ${posts.createdAt} < ${rangeEnd(scope)}
        group by 1
      ), published as (
        select ${barOf(posts.publishedAt)} as at, count(*) as n from ${posts}
        where ${onWebsite(scope)} and ${isPublishedIn(scope)}
        group by 1
      )
    select to_char(bars.at, 'YYYY-MM-DD') as "from",
      coalesce(created.n, 0)::int as created,
      coalesce(published.n, 0)::int as published
    from generate_series(
      date_trunc(${bucket}, ${start}::timestamptz at time zone ${scope.timeZone}),
      date_trunc(${bucket}, ${scope.to}::timestamptz at time zone ${scope.timeZone}),
      ${`1 ${bucket}`}::interval) as bars(at)
    left join created on created.at = bars.at
    left join published on published.at = bars.at
    order by bars.at`,
  );

  return { bucket, bars: rows };
};

/** How many posts went live in each weekday's hour of the range, in its time zone. */
export const heatmapReport = async (scope: ReportScope) => {
  const weekday = sql<number>`extract(isodow from ${localTime(posts.publishedAt, scope)})::int`;
  const hour = sql<number>`extract(hour from ${localTime(posts.publishedAt, scope)})::int`;

  return (
    scope.tx
      .select({ weekday, hour, posts: count() })
      .from(posts)
      .where(and(onWebsite(scope), isPublishedIn(scope)))
      // By position: the time zone is a parameter, so the expressions would not match.
      .groupBy(sql`1`, sql`2`)
  );
};

/** The posts in each status now, whatever the range; every status, none left out. */
export const statusesReport = async (scope: ReportScope) => {
  const rows = await scope.tx
    .select({ status: posts.status, posts: count() })
    .from(posts)
    .where(onWebsite(scope))
    .groupBy(posts.status);

  const counts = new Map(rows.map((row) => [row.status, row.posts]));

  return POST_STATUSES.map((status) => ({ status, posts: counts.get(status) ?? 0 }));
};
