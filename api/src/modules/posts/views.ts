import { ORPCError } from '@orpc/server';
import { and, desc, eq, gte, lt, sql, sum, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import type { Reaction } from '#/db/enums.ts';
import { postViews, posts } from '#/db/schema/posts.ts';
import { reads } from '#/orpc.ts';
import { openWebsite, readingLanguage, type Website } from '../access.ts';
import { visibleOn } from '../post-scope.ts';
import { Id, Language } from '../inputs.ts';
import { Translated } from '../outputs.ts';
import { inLanguage } from '../translations/fields.ts';
import { notTrashed, Post, postColumns, postSummaryColumns, typeIdOf } from './query.ts';

/** Daily view counts older than this are deleted; "most viewed" looks back at most this far. */
export const VIEW_RETENTION_DAYS = 400;

const DAY = 24 * 60 * 60 * 1000;

/** The day a time falls on in UTC, as daily counts store it: `2026-12-11`. */
export const utcDay = (date: Date) => date.toISOString().slice(0, 10);

/** Counts a view: the post's total and today's count, and drops counts past retention. */
export const countView = async (tx: Tx, post: { id: string; orgId: string }) => {
  const today = utcDay(new Date());

  await tx
    .update(posts)
    .set({ viewCount: sql`${posts.viewCount} + 1` })
    .where(eq(posts.id, post.id));
  await tx
    .insert(postViews)
    .values({ orgId: post.orgId, postId: post.id, day: today, count: 1 })
    .onConflictDoUpdate({
      target: [postViews.orgId, postViews.postId, postViews.day],
      set: { count: sql`${postViews.count} + 1` },
    });
  await tx
    .delete(postViews)
    .where(
      and(
        eq(postViews.postId, post.id),
        lt(postViews.day, utcDay(new Date(Date.now() - VIEW_RETENTION_DAYS * DAY))),
      ),
    );
};

/** The reactions a post takes: its own, or the website's when it sets none. */
export const reactionsOf = (
  post: Pick<Post, 'reactions'>,
  website: Pick<Website, 'postReactions'>,
) => post.reactions ?? website.postReactions;

/**
 * Adds or takes back one reaction. Only the reactions the post takes are
 * accepted, and a count never goes below zero. One statement, so concurrent
 * reactions all count.
 */
export const react = async (
  tx: Tx,
  post: Pick<Post, 'id' | 'reactions'>,
  website: Pick<Website, 'postReactions'>,
  { reaction, add }: { reaction: Reaction; add: boolean },
) => {
  if (!reactionsOf(post, website).includes(reaction)) {
    throw new ORPCError('BAD_REQUEST', { message: 'This post does not take that reaction' });
  }

  const next = add
    ? sql`coalesce((${posts.reactionCounts} ->> ${reaction})::int, 0) + 1`
    : sql`greatest(coalesce((${posts.reactionCounts} ->> ${reaction})::int, 0) - 1, 0)`;

  const [updated] = await tx
    .update(posts)
    .set({
      reactionCounts: sql`jsonb_strip_nulls(${posts.reactionCounts} || jsonb_build_object(${reaction}::text, nullif(${next}, 0)))`,
    })
    .where(eq(posts.id, post.id))
    .returning({ id: posts.id, reactionCounts: posts.reactionCounts });

  if (!updated) throw new ORPCError('NOT_FOUND', { message: 'No such post' });

  return updated;
};

export const MostViewedInput = z.object({
  websiteId: Id,
  days: z.number().int().min(1).default(7),
  limit: z.number().int().min(1).max(100).default(10),
  language: Language.optional(),
  type: z.string().trim().max(100).optional(),
});

export type MostViewedInput = z.infer<typeof MostViewedInput>;

/** A post in "most viewed": its views in the days asked for. */
export const ViewedPost = Post.extend({ recentViewCount: z.number(), ...Translated });

/** How "most viewed" picks and orders posts over the last `days`, best first. */
const ranking = async (tx: Tx, input: MostViewedInput, extra: (SQL | undefined)[]) => {
  const days = Math.min(input.days, VIEW_RETENTION_DAYS);
  const since = utcDay(new Date(Date.now() - (days - 1) * DAY));
  const recent = sum(postViews.count).mapWith(Number);

  return {
    recent,
    where: and(
      eq(posts.websiteId, input.websiteId),
      notTrashed,
      gte(postViews.day, since),
      input.type ? eq(posts.type, await typeIdOf(tx, input.websiteId, input.type)) : undefined,
      ...extra,
    ),
    orderBy: [desc(recent), desc(posts.id)],
  };
};

/**
 * Posts in use by views over the last `days` (at most `VIEW_RETENTION_DAYS`), with
 * `recentViewCount`.
 */
export const mostViewed = async (
  tx: Tx,
  input: MostViewedInput,
  extra: (SQL | undefined)[] = [],
) => {
  const { recent, where, orderBy } = await ranking(tx, input, extra);

  return tx
    .select({ ...postColumns, recentViewCount: recent })
    .from(postViews)
    .innerJoin(posts, eq(posts.id, postViews.postId))
    .where(where)
    .groupBy(posts.id)
    .orderBy(...orderBy)
    .limit(input.limit);
};

/** `mostViewed` without the heavy columns. */
export const mostViewedSummaries = async (
  tx: Tx,
  input: MostViewedInput,
  extra: (SQL | undefined)[] = [],
) => {
  const { recent, where, orderBy } = await ranking(tx, input, extra);

  return tx
    .select({ ...postSummaryColumns, recentViewCount: recent })
    .from(postViews)
    .innerJoin(posts, eq(posts.id, postViews.postId))
    .where(where)
    .groupBy(posts.id)
    .orderBy(...orderBy)
    .limit(input.limit);
};

const mostViewedForMembers = reads(PERMISSIONS.view)
  .route({
    summary:
      "Lists a website's most viewed posts over the last `days` (default 7), with each post's views in that time",
  })
  .input(MostViewedInput)
  .output(z.array(ViewedPost))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const language = readingLanguage(member, website, input.language);
    const rows = await mostViewed(tx, input, [await visibleOn(tx, member, website.id)]);

    return inLanguage(tx, 'post', rows, language, website.language);
  });

export const viewProcedures = { mostViewed: mostViewedForMembers };
