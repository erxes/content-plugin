import { and, eq, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { posts } from '#/db/schema/posts.ts';
import { TrashFigures, trashFigures } from './audit.ts';
import {
  isCreatedIn,
  isPublishedIn,
  onWebsite,
  postViewsIn,
  previousScope,
  publishedIn,
  type ReportScope,
  viewsComplete,
} from './scope.ts';

/** A draft untouched this long is stale. */
const STALE_DAYS = 30;

const DAY = 24 * 60 * 60 * 1000;

const Figures = TrashFigures.extend({
  /** Posts written in the range. */
  created: z.number(),
  /** Posts that first went live in the range. */
  published: z.number(),
  /** Views in the range; null when the views of the range before it are no longer kept. */
  views: z.number().nullable(),
  /** The median hours from writing a post to it going live, of those that went live. */
  hoursToPublish: z.number().nullable(),
});

export const Summary = Figures.extend({
  views: z.number(),
  /** Drafts open now, and those of them untouched for 30 days. */
  drafts: z.number(),
  staleDrafts: z.number(),
  /** Posts waiting to go live now, and when the next does. */
  scheduled: z.number(),
  nextScheduledAt: z.date().nullable(),
  /** The same figures over the range just before it, as long; null for all time. */
  previous: Figures.nullable(),
});

const figuresOf = async (scope: ReportScope) => {
  const { join, views } = postViewsIn(scope);
  const stale = new Date(scope.now.getTime() - STALE_DAYS * DAY);
  const isDraft = eq(posts.status, 'draft');
  const isScheduled = eq(posts.status, 'scheduled');

  const query = scope.tx
    .select({
      created: sql<number>`count(*) filter (where ${isCreatedIn(scope)})`.mapWith(Number),
      published: publishedIn(scope),
      views: sql<number>`coalesce(sum(${views}), 0)`.mapWith(Number),
      // A post published as it is written goes live a moment before its row is stamped; an
      // imported one went live long before.
      hoursToPublish: sql<number | null>`round((percentile_cont(0.5) within group (order by
        greatest(extract(epoch from ${posts.publishedAt} - ${posts.createdAt}), 0) / 3600)
        filter (where ${isPublishedIn(scope)}
          and ${posts.publishedAt} > ${posts.createdAt} - interval '1 minute'))::numeric, 1)`.mapWith(
        (value: string | null) => (value === null ? null : Number(value)),
      ),
      drafts: sql<number>`count(*) filter (where ${isDraft})`.mapWith(Number),
      staleDrafts:
        sql<number>`count(*) filter (where ${and(isDraft, lt(posts.updatedAt, stale))})`.mapWith(
          Number,
        ),
      scheduled: sql<number>`count(*) filter (where ${isScheduled})`.mapWith(Number),
      nextScheduledAt:
        sql<Date | null>`min(${posts.scheduledAt}) filter (where ${isScheduled})`.mapWith(
          (value: string | Date | null) => (value === null ? null : new Date(value)),
        ),
    })
    .from(posts)
    .$dynamic();

  if (join) query.leftJoin(join, eq(join.postId, posts.id));

  const [row] = await query.where(onWebsite(scope));

  return (
    row ?? {
      created: 0,
      published: 0,
      views: 0,
      hoursToPublish: null,
      drafts: 0,
      staleDrafts: 0,
      scheduled: 0,
      nextScheduledAt: null,
    }
  );
};

/** The posts' figures and what went to the Trash and out of it. */
const rangeOf = async (scope: ReportScope) => {
  const [figures, trash] = await Promise.all([figuresOf(scope), trashFigures(scope)]);

  return { ...figures, ...trash };
};

/**
 * Posts written and going live, views, how long posts take to go live, and posts moved to the
 * Trash, restored and deleted forever over the range, with the range before it to compare; and
 * the drafts and scheduled posts open now.
 */
export const summaryReport = async (scope: ReportScope): Promise<z.infer<typeof Summary>> => {
  const before = previousScope(scope);

  const [now, earlier] = await Promise.all([rangeOf(scope), before ? rangeOf(before) : null]);

  return {
    ...now,
    previous:
      before && earlier
        ? {
            created: earlier.created,
            published: earlier.published,
            views: viewsComplete(before) ? earlier.views : null,
            hoursToPublish: earlier.hoursToPublish,
            trashed: earlier.trashed,
            restored: earlier.restored,
            deleted: earlier.deleted,
          }
        : null,
  };
};
