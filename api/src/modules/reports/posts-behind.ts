import { ORPCError } from '@orpc/server';
import { and, count, desc, eq, gt, type SQL, sql } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { AUTHOR_KINDS, POST_STATUSES } from '#/db/enums.ts';
import { posts } from '#/db/schema/posts.ts';
import { reads } from '#/orpc.ts';
import { openWebsite, seesReports } from '../access.ts';
import { Id, Paging } from '../inputs.ts';
import { bucketEnd, keptSince } from '../overview/views.ts';
import {
  isCreatedIn,
  isPublishedIn,
  onWebsite,
  postViewsIn,
  type ReportScope,
  reportScope,
} from './scope.ts';
import { ReportInput } from './shared.ts';
import { localTime } from './timeline.ts';

/** What a chart counts, and the part of it that was opened; without a part, the whole range. */
const Part = z
  .object({
    /** Posts written, gone live or read in the range. */
    by: z.enum(['created', 'published', 'viewed']),
    /** One bar of `activity` or `viewsSeries`: its `from`, and the chart's `bucket`. */
    bar: z.iso.date().optional(),
    bucket: z.enum(['day', 'week', 'month']).optional(),
    /** One cell of `heatmap`: a weekday, 1 for Monday to 7 for Sunday, and an hour. */
    weekday: z.number().int().min(1).max(7).optional(),
    hour: z.number().int().min(0).max(23).optional(),
  })
  .refine(({ bar, bucket }) => !bar === !bucket, 'A bar needs its bucket, and a bucket its bar');

type Part = z.infer<typeof Part>;

const PostBehind = z.object({
  id: z.string(),
  title: z.string(),
  status: z.enum(POST_STATUSES),
  authorKind: z.enum(AUTHOR_KINDS),
  authorId: z.string().nullable(),
  authorName: z.string().nullable(),
  createdAt: z.date(),
  publishedAt: z.date().nullable(),
  /** Views in the range, or in the bar for `viewed`. */
  views: z.number(),
});

/** The scope with its views narrowed to a bar's days: the UTC days `viewsSeries` counts. */
const viewsInBar = (scope: ReportScope, { bar, bucket }: Part): ReportScope => {
  if (!bar || !bucket) return scope;

  const first = scope.viewsFrom ?? keptSince(scope.now);
  const end = bucketEnd(bar, bucket);

  return {
    ...scope,
    viewsFrom: bar > first ? bar : first,
    viewsTo: end < scope.viewsTo ? end : scope.viewsTo,
  };
};

/** The posts whose writing or going live a chart's part counts, in the range's time zone. */
const timedIn = (scope: ReportScope, part: Part): SQL | undefined => {
  const column = part.by === 'created' ? posts.createdAt : posts.publishedAt;
  const local = localTime(column, scope);

  return and(
    part.by === 'created' ? isCreatedIn(scope) : isPublishedIn(scope),
    part.bar && part.bucket
      ? sql`date_trunc(${part.bucket}, ${local}) = ${part.bar}::timestamp`
      : undefined,
    part.weekday === undefined ? undefined : sql`extract(isodow from ${local}) = ${part.weekday}`,
    part.hour === undefined ? undefined : sql`extract(hour from ${local}) = ${part.hour}`,
  );
};

/** The posts a chart's part counts, a page at a time, and how many there are in all. */
const postsBehind = async (
  whole: ReportScope,
  part: Part,
  { page, perPage }: z.infer<typeof Paging>,
) => {
  const isViewed = part.by === 'viewed';
  const scope = isViewed ? viewsInBar(whole, part) : whole;
  const { join, views } = postViewsIn(scope);

  const where = and(onWebsite(scope), isViewed ? gt(views, 0) : timedIn(scope, part));

  const items = scope.tx
    .select({
      id: posts.id,
      title: posts.title,
      status: posts.status,
      authorKind: posts.authorKind,
      authorId: posts.authorId,
      authorName: posts.authorName,
      createdAt: posts.createdAt,
      publishedAt: posts.publishedAt,
      views: views.mapWith(Number),
    })
    .from(posts)
    .$dynamic();

  const total = scope.tx.select({ value: count() }).from(posts).$dynamic();

  if (join) {
    items.leftJoin(join, eq(join.postId, posts.id));
    total.leftJoin(join, eq(join.postId, posts.id));
  }

  const newest = { created: posts.createdAt, published: posts.publishedAt, viewed: views };

  const [rows, [counted]] = await Promise.all([
    items
      .where(where)
      .orderBy(desc(newest[part.by]), desc(posts.id))
      .limit(perPage)
      .offset((page - 1) * perPage),
    total.where(where),
  ]);

  return { items: rows, totalCount: counted?.value ?? 0 };
};

/** The posts behind a report's chart: what a bar, a cell or a category's row counts. */
export const postsBehindProcedure = reads(PERMISSIONS.view)
  .route({
    summary:
      "The posts a report's chart counts between `from` and `to` (as `reports.get`), a page at a time with how many there are in all: written, gone live (newest first) or read (most read first), in one bar, one weekday and hour, or one category. With `authorId`, that writer's only. A member's own, or everyone's with `reports.view`",
  })
  .input(
    ReportInput.and(Part)
      .and(Paging)
      .and(z.object({ authorId: Id.optional() })),
  )
  .output(z.object({ items: z.array(PostBehind), totalCount: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    if (input.authorId !== member.userId && !seesReports(member)) {
      throw new ORPCError('FORBIDDEN', { message: 'Reports need the reports.view permission' });
    }

    const website = await openWebsite(tx, member, input.websiteId);
    const scope = await reportScope(tx, member, website.id, input);

    return postsBehind({ ...scope, author: input.authorId ?? null }, input, input);
  });
