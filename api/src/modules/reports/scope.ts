import type { PluginMember } from '@erxes/plugin-sdk';
import { and, arrayContains, eq, gte, isNotNull, lt, lte, type SQL, sql, sum } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { postViews, posts } from '#/db/schema/posts.ts';
import { seesAllAuthors, seesReports } from '../access.ts';
import { postScopes, visiblePosts } from '../post-scope.ts';
import { keptSince, utcDay } from '../overview/views.ts';
import { notTrashed } from '../posts/query.ts';

/** An IANA time zone, as the member's browser names it; weeks and hours are counted in it. */
const TimeZone = z
  .string()
  .max(64)
  .refine((zone) => {
    try {
      return Boolean(new Intl.DateTimeFormat('en', { timeZone: zone }));
    } catch {
      return false;
    }
  }, 'Unknown time zone');

/** A report's range, as it is asked for: all time without `from`, now without `to`. */
export const ReportRange = z.object({
  /** The range's start; omitted, since the website started. */
  from: z.date().optional(),
  /** The range's end; omitted, now. */
  to: z.date().optional(),
  timeZone: TimeZone.default('UTC'),
});

/** One website's reports over a range: all time without `from`. */
export interface ReportScope {
  tx: Tx;
  websiteId: string;
  /** The range's start; null since the website started. */
  from: Date | null;
  to: Date;
  now: Date;
  timeZone: string;
  /** The first day views are counted from: the range's, or the first one still kept. */
  viewsFrom: string | null;
  viewsTo: string;
  /** The member's categories, or null when the website doesn't limit them. */
  allowed: Set<string> | null;
  /** The posts the member may see: `visiblePosts`. */
  visible: SQL | undefined;
  /**
   * Whether the member sees every post of the website but drafts held for another editor's
   * review: everyone's posts, of every type and in every category.
   */
  everyPost: boolean;
  /** One category's posts only, or `none` for the posts in no category; null for all. */
  category: string | null;
  /** One member's posts only, for their own report; null for everyone's. */
  author: string | null;
  /**
   * Only posts members wrote: what a writer is measured against leaves out the website's own posts
   * and an old site's authors.
   */
  members: boolean;
}

const viewsFromOf = (from: Date | null, now: Date) => {
  if (!from) return null;

  const kept = keptSince(now);

  return utcDay(from) < kept ? kept : utcDay(from);
};

export const reportScope = async (
  tx: Tx,
  member: PluginMember,
  websiteId: string,
  range: z.infer<typeof ReportRange> & { categoryId?: string },
): Promise<ReportScope> => {
  const now = new Date();
  const from = range.from ?? null;
  const to = range.to ?? now;
  const scopes = await postScopes(tx, member, [websiteId]);
  // Reading reports is seeing everyone's figures, as everyone's posts would show them.
  const everyone = seesReports(member) || seesAllAuthors(member);

  return {
    tx,
    websiteId,
    from,
    to,
    now,
    timeZone: range.timeZone,
    allowed: scopes.categories.get(websiteId) ?? null,
    visible: visiblePosts(member, scopes, { everyone }),
    everyPost: everyone && !scopes.categories.has(websiteId) && !scopes.types.has(websiteId),
    viewsFrom: viewsFromOf(from, now),
    viewsTo: utcDay(to),
    category: range.categoryId ?? null,
    author: null,
    members: false,
  };
};

/** The same report over the range just before it, as long; null for all time. */
export const previousScope = (scope: ReportScope): ReportScope | null => {
  if (!scope.from) return null;

  const to = new Date(scope.from.getTime() - 1);
  const from = new Date(scope.from.getTime() - (scope.to.getTime() - scope.from.getTime()));

  return { ...scope, from, to, viewsFrom: viewsFromOf(from, scope.now), viewsTo: utcDay(to) };
};

/** Whether the scope's views cover all of its range, so they compare with another's. */
export const viewsComplete = (scope: ReportScope) =>
  !scope.from || scope.viewsFrom === utcDay(scope.from);

/**
 * Where the range ends, exclusive. `to` counts to the millisecond and the tables to the
 * microsecond, so the range runs to the end of `to`'s millisecond: an event written in the
 * millisecond a report is asked for is in it.
 */
export const rangeEnd = (scope: ReportScope) => new Date(scope.to.getTime() + 1);

/** The rows whose time falls in the range. */
export const between = (column: AnyPgColumn<{ data: Date }>, scope: ReportScope) =>
  and(scope.from ? gte(column, scope.from) : undefined, lt(column, rangeEnd(scope)));

/** Posts that first went live in the range. */
export const isPublishedIn = (scope: ReportScope) => between(posts.publishedAt, scope);

/** Posts moved to the Trash in the range. */
export const isTrashedIn = (scope: ReportScope) => between(posts.deletedAt, scope);

/** Posts written in the range. */
export const isCreatedIn = (scope: ReportScope) => between(posts.createdAt, scope);

/** The website's posts that first went live in the range. */
export const publishedIn = (scope: ReportScope) =>
  sql<number>`count(*) filter (where ${isPublishedIn(scope)})`.mapWith(Number);

/** A post's words as a reader sees them: its content without tags, split on spaces. */
const wordsOf = sql<number>`coalesce(array_length(regexp_split_to_array(
  nullif(trim(regexp_replace(${posts.content}, '<[^>]*>', ' ', 'g')), ''), '\\s+'), 1), 0)`;

/** The average words of the posts that went live in the range, whole; 0 when none did. */
export const averageWords = (scope: ReportScope) =>
  sql<number>`coalesce(round(avg(${wordsOf}) filter (where ${isPublishedIn(scope)})), 0)`.mapWith(
    Number,
  );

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

/** The posts in a category, or in none. */
export const inCategory = (category: string) =>
  category === 'none'
    ? sql`cardinality(${posts.categoryIds}) = 0`
    : arrayContains(posts.categoryIds, [category]);

/** {@link onWebsite}'s posts, those in the Trash too. */
export const ofWebsite = (scope: ReportScope) =>
  and(
    eq(posts.websiteId, scope.websiteId),
    scope.visible,
    scope.category ? inCategory(scope.category) : undefined,
    scope.author
      ? and(eq(posts.authorKind, 'member'), eq(posts.authorId, scope.author))
      : undefined,
    scope.members ? and(eq(posts.authorKind, 'member'), isNotNull(posts.authorId)) : undefined,
  );

/**
 * The website's posts in use the member may see, and only the author's when the report is
 * theirs, or only members' when measuring a writer against them: posts in the Trash count in no
 * figure.
 */
export const onWebsite = (scope: ReportScope) => and(ofWebsite(scope), notTrashed);
