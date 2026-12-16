import { and, asc, count, eq, gte, lt, lte, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { pages } from '#/db/schema/pages.ts';
import { posts } from '#/db/schema/posts.ts';
import { translations } from '#/db/schema/translations.ts';
import { reads } from '#/orpc.ts';
import { openWebsite, type Website } from '../access.ts';
import { visibleOn } from '../category-access/scope.ts';
import { Id } from '../inputs.ts';
import {
  allTimeViews,
  keptSince,
  mostViewedIn,
  seriesOf,
  totalOf,
  utcDay,
  viewsByDay,
} from './views.ts';
import { notTrashed } from '../posts/query.ts';
import { live } from '../trash/live.ts';

const DAY = 24 * 60 * 60 * 1000;

/** How far ahead "coming up" looks. */
const UPCOMING_DAYS = 7;

/** A figure this period, and the one before it; null where nothing is kept that far back. */
const Change = z.object({ current: z.number(), previous: z.number().nullable() });

export const Overview = z.object({
  published: Change,
  /** `since`: the first day counted, when the range starts before daily views are kept. */
  views: Change.extend({ since: z.string().nullable() }),
  /** The range's views as bars of a day, a week or a month, oldest first, none left out. */
  viewsSeries: z.object({
    bucket: z.enum(['day', 'week', 'month']),
    bars: z.array(z.object({ from: z.string(), views: z.number() })),
  }),
  /** The range's most read posts. */
  mostViewed: z.array(z.object({ id: z.string(), title: z.string(), views: z.number() })),
  attention: z.object({
    drafts: z.number(),
    draftPages: z.number(),
    /** Per other language of the website: its published posts with no translation. */
    untranslated: z.array(z.object({ language: z.string(), posts: z.number() })),
  }),
  /** What publishes or archives within the week, soonest first. */
  upcoming: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      event: z.enum(['publish', 'archive']),
      at: z.date(),
    }),
  ),
});

interface Scope {
  tx: Tx;
  website: Website;
  /** The posts the member may see: `visiblePosts`. */
  visible: SQL | undefined;
  now: Date;
  /** The range's start; null since the website started. */
  from: Date | null;
  to: Date;
}

/** The website's posts in use the member may see. */
const postsWhere = ({ website, visible }: Scope, ...conditions: (SQL | undefined)[]) =>
  and(eq(posts.websiteId, website.id), notTrashed, visible, ...conditions);

const countPosts = async (scope: Scope, ...conditions: (SQL | undefined)[]) => {
  const [row] = await scope.tx
    .select({ value: count() })
    .from(posts)
    .where(postsWhere(scope, ...conditions));

  return row?.value ?? 0;
};

/** Posts that first went live in the range, and in as long a range just before it. */
const published = async (scope: Scope) => {
  const { from, to } = scope;

  if (!from) {
    return { current: await countPosts(scope, lte(posts.publishedAt, to)), previous: null };
  }

  const before = new Date(from.getTime() - (to.getTime() - from.getTime()));

  const [current, previous] = await Promise.all([
    countPosts(scope, gte(posts.publishedAt, from), lte(posts.publishedAt, to)),
    countPosts(scope, gte(posts.publishedAt, before), lt(posts.publishedAt, from)),
  ]);

  return { current, previous };
};

/**
 * The range's views, as a figure, as bars, and by post. All time is each post's running total.
 * Daily views are kept `VIEW_RETENTION_DAYS`: a range that starts earlier counts from then
 * (`since`), and one whose range before it is not kept has nothing to compare.
 */
const viewFigures = async (scope: Scope) => {
  const views = { tx: scope.tx, where: postsWhere(scope) };
  const kept = keptSince(scope.now);
  const end = utcDay(scope.to);

  if (!scope.from) {
    const [current, recent, top] = await Promise.all([
      allTimeViews(views),
      viewsByDay(views, kept, end),
      mostViewedIn(views, null, end),
    ]);

    const first = [...recent.keys()].toSorted()[0] ?? end;

    return {
      views: { current, previous: null, since: null },
      viewsSeries: seriesOf(recent, first, end),
      mostViewed: top,
    };
  }

  const start = utcDay(scope.from);
  const counted = start < kept ? kept : start;

  const before = utcDay(
    new Date(scope.from.getTime() - (scope.to.getTime() - scope.from.getTime())),
  );

  const dayBefore = utcDay(new Date(scope.from.getTime() - DAY));

  const [days, previous, top] = await Promise.all([
    viewsByDay(views, counted, end),
    before >= kept ? viewsByDay(views, before, dayBefore) : null,
    mostViewedIn(views, counted, end),
  ]);

  return {
    views: {
      current: totalOf(days),
      previous: previous ? totalOf(previous) : null,
      since: counted > start ? counted : null,
    },
    viewsSeries: seriesOf(days, counted, end),
    mostViewed: top,
  };
};

/** Drafts, draft pages, and each other language's published posts with no translation. */
const attention = async (scope: Scope) => {
  const { tx, website } = scope;
  const others = website.languages.filter((language) => language !== website.language);

  const [drafts, [pageRow], untranslated] = await Promise.all([
    countPosts(scope, eq(posts.status, 'draft')),
    tx
      .select({ value: count() })
      .from(pages)
      .where(and(eq(pages.websiteId, website.id), eq(pages.status, 'draft'), live(pages))),
    Promise.all(
      others.map(async (language) => ({
        language,
        posts: await countPosts(
          scope,
          eq(posts.status, 'published'),
          sql`not exists (select 1 from ${translations} t where t.object_type = 'post'
            and t.object_id = ${posts.id} and t.language = ${language})`,
        ),
      })),
    ),
  ]);

  return { drafts, draftPages: pageRow?.value ?? 0, untranslated };
};

/** Scheduled posts going live, and live posts being archived, within the week. */
const upcoming = async (scope: Scope) => {
  const { tx, now } = scope;
  const until = new Date(now.getTime() + UPCOMING_DAYS * DAY);
  const fields = { id: posts.id, title: posts.title };

  const [publishing, archiving] = await Promise.all([
    tx
      .select({ ...fields, at: posts.scheduledAt })
      .from(posts)
      .where(
        postsWhere(
          scope,
          eq(posts.status, 'scheduled'),
          gte(posts.scheduledAt, now),
          lte(posts.scheduledAt, until),
        ),
      )
      .orderBy(asc(posts.scheduledAt))
      .limit(10),
    tx
      .select({ ...fields, at: posts.archiveAt })
      .from(posts)
      .where(
        postsWhere(
          scope,
          eq(posts.status, 'published'),
          gte(posts.archiveAt, now),
          lte(posts.archiveAt, until),
        ),
      )
      .orderBy(asc(posts.archiveAt))
      .limit(10),
  ]);

  return [
    ...publishing.flatMap(({ at, ...post }) =>
      at ? [{ ...post, at, event: 'publish' as const }] : [],
    ),
    ...archiving.flatMap(({ at, ...post }) =>
      at ? [{ ...post, at, event: 'archive' as const }] : [],
    ),
  ]
    .toSorted((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, 10);
};

/**
 * The website at a glance over a range (all time without `from`): what went live and how much
 * it was read, what waits on someone, and what is about to change. A member without
 * `all_authors` sees their own posts' figures.
 */
const get = reads(PERMISSIONS.view)
  .route({
    summary:
      'Sums up a website between `from` and `to` (ISO date-times; all time without `from`): posts published and views against the period before, views by day, week or month, most read posts, drafts and untranslated posts waiting, and what publishes or archives in the next 7 days',
  })
  .input(
    z
      .object({
        websiteId: Id,
        /** The range's start; omitted, since the website started. */
        from: z.date().optional(),
        /** The range's end; omitted, now. */
        to: z.date().optional(),
      })
      .refine(({ from, to }) => !from || !to || from <= to, 'The range ends before it starts'),
  )
  .output(Overview)
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const now = new Date();

    const scope: Scope = {
      tx,
      website,
      visible: await visibleOn(tx, member, website.id),
      now,
      from: input.from ?? null,
      to: input.to ?? now,
    };

    const [publishedCounts, viewCounts, waiting, coming] = await Promise.all([
      published(scope),
      viewFigures(scope),
      attention(scope),
      upcoming(scope),
    ]);

    return { published: publishedCounts, ...viewCounts, attention: waiting, upcoming: coming };
  });

export const overviewProcedures = { get };
