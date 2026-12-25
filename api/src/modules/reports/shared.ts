import { z } from 'zod';
import { Id } from '../inputs.ts';
import { keptSince, seriesOf, utcDay, viewsByDay } from '../overview/views.ts';
import { CategoryRow, categoriesReport } from './categories.ts';
import { onWebsite, ReportRange, type ReportScope } from './scope.ts';
import { Summary, summaryReport } from './summary.ts';
import {
  ActivityReport,
  activityReport,
  HeatmapCell,
  heatmapReport,
  startOf,
  StatusRow,
  statusesReport,
} from './timeline.ts';
import { TopPost, topPostsReport } from './top-posts.ts';

/** A report's input: the website, its range, and one category for a report of its posts alone. */
export const ReportInput = ReportRange.extend({
  websiteId: Id,
  /** A category's id, or `none` for the posts in no category. */
  categoryId: Id.optional(),
}).refine(({ from, to }) => !from || !to || from <= to, 'The range ends before it starts');

/** What a website report and a writer's both show. */
export const SharedReports = z.object({
  /** The first day views are counted from, when the range starts before daily views are kept. */
  viewsSince: z.string().nullable(),
  summary: Summary,
  /** The range's views as bars of a day, a week or a month: the daily views still kept. */
  viewsSeries: z.object({
    bucket: z.enum(['day', 'week', 'month']),
    bars: z.array(z.object({ from: z.string(), views: z.number() })),
  }),
  activity: ActivityReport,
  /** Posts in each status now, whatever the range. */
  statuses: z.array(StatusRow),
  topPosts: z.array(TopPost),
  heatmap: z.array(HeatmapCell),
  categories: z.array(CategoryRow),
});

/**
 * Where all time's views chart starts: the first post's day, or the first day views are still
 * kept when it is older; so a newer website's chart has no empty months before it.
 */
const allTimeViewsFrom = async (scope: ReportScope) => {
  const kept = keptSince(scope.now);
  const first = utcDay(await startOf(scope));

  return first > kept ? first : kept;
};

/** The parts a website report and a writer's share, for the scope's posts. */
export const sharedReports = async (scope: ReportScope): Promise<z.infer<typeof SharedReports>> => {
  const from = scope.viewsFrom ?? (await allTimeViewsFrom(scope));

  const [summary, days, activity, statuses, topPosts, heatmap, categories] = await Promise.all([
    summaryReport(scope),
    viewsByDay({ tx: scope.tx, where: onWebsite(scope) }, from, scope.viewsTo),
    activityReport(scope),
    statusesReport(scope),
    topPostsReport(scope),
    heatmapReport(scope),
    categoriesReport(scope),
  ]);

  const asked = scope.from?.toISOString().slice(0, 10);

  return {
    viewsSince: asked && scope.viewsFrom !== asked ? scope.viewsFrom : null,
    summary,
    viewsSeries: seriesOf(days, from, scope.viewsTo),
    activity,
    statuses,
    topPosts,
    heatmap,
    categories,
  };
};
