import type { CustomerNotificationInput } from '@erxes/core-contract';
import { enqueueJob } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { core, JOBS, TIMELINES } from '#/core.ts';
import { type Tx, withOrg } from '#/db/client.ts';
import type { PostStatus } from '#/db/enums.ts';
import { posts } from '#/db/schema/posts.ts';
import { subscriptions } from '#/db/schema/subscriptions.ts';
import { websites } from '#/db/schema/websites.ts';
import { logger } from '#/logger.ts';
import { followsPost } from '../subscriptions/subscriptions.ts';
import { publishPostNotified } from './activity.ts';
import { postPath } from './path.ts';
import { postColumns, settleSchedule } from './query.ts';

type Live = {
  id: string;
  status: PostStatus;
  scheduledAt: Date | null;
  notifySubscribers: boolean;
  notifiedAt: Date | null;
};

/**
 * In the transaction that publishes or schedules a post for the first time, queues sending it
 * to its subscribers: now, or at the scheduled time. `wasLive` is whether it had gone live
 * before this change (its `publishedAt`), so republishing an old post sends nothing. The job
 * checks again when it runs, so a moved or cancelled schedule sends nothing early.
 */
export const queueNotify = async (tx: Tx, orgId: string, post: Live, wasLive: boolean) => {
  if (wasLive || post.notifiedAt || !post.notifySubscribers) return;

  if (post.status !== 'published' && post.status !== 'scheduled') return;

  const runAt = post.status === 'scheduled' ? (post.scheduledAt ?? undefined) : undefined;

  await enqueueJob(tx, {
    orgId,
    name: JOBS.notifySubscribers,
    payload: { postId: post.id },
    runAt,
    dedupeKey: `post:${post.id}:${runAt?.toISOString() ?? 'now'}`,
  });
};

/** The live post, its website and who follows it; nothing when it shouldn't go out (any more). */
const due = (orgId: string, postId: string) =>
  withOrg(orgId, async (tx) => {
    const [found] = await tx
      .select({ websiteId: posts.websiteId })
      .from(posts)
      .where(eq(posts.id, postId));

    if (!found) return null;

    await settleSchedule(tx, found.websiteId);

    const [[post], [website]] = await Promise.all([
      tx.select(postColumns).from(posts).where(eq(posts.id, postId)),
      tx.select().from(websites).where(eq(websites.id, found.websiteId)),
    ]);

    if (!post || !website || post.status !== 'published') return null;

    if (post.notifiedAt || !post.notifySubscribers) return null;

    // One row per customer who follows the website or one of the post's categories; email when
    // any of those asks for it.
    const followers = await tx
      .select({
        customerId: subscriptions.customerId,
        email: sql<boolean>`bool_or(${subscriptions.email})`,
      })
      .from(subscriptions)
      .where(followsPost(website.id, post.categoryIds))
      .groupBy(subscriptions.customerId)
      .orderBy(subscriptions.customerId);

    return { post, website, followers };
  });

type Due = NonNullable<Awaited<ReturnType<typeof due>>>;

const isUnknownRecipient = (error: unknown) =>
  error instanceof ORPCError && error.code === 'INVALID_RECIPIENT';

/**
 * Sends to these customers, halving a batch core refuses for an unknown customer until it finds
 * them; their subscriptions go (core deleted or merged them before its event came).
 */
const send = async (
  orgId: string,
  input: Omit<CustomerNotificationInput, 'customerIds' | 'everyone'>,
  customerIds: string[],
): Promise<number> => {
  try {
    const { created } = await core.forOrg(orgId).customerNotifications.create({
      ...input,
      customerIds,
    });

    return created;
  } catch (error) {
    if (!isUnknownRecipient(error)) throw error;

    if (customerIds.length === 1) {
      logger.warn({ orgId, customerId: customerIds[0] }, 'subscriber is not a customer any more');
      await withOrg(orgId, (tx) =>
        tx.delete(subscriptions).where(inArray(subscriptions.customerId, customerIds)),
      );

      return 0;
    }

    const half = Math.ceil(customerIds.length / 2);

    return (
      (await send(orgId, input, customerIds.slice(0, half))) +
      (await send(orgId, input, customerIds.slice(half)))
    );
  }
};

const BATCH = 500;

/** Each group of followers, 500 at a time, one batch after another. */
const sendAll = async (
  orgId: string,
  { post, website }: Due,
  followers: string[],
  email: boolean,
) => {
  const url = website.publicUrl
    ? `${website.publicUrl.replace(/\/+$/u, '')}${postPath(website, post)}`
    : null;
  const body = [post.excerpt.trim(), url].filter(Boolean).join('\n\n').slice(0, 2000);

  const input = {
    kind: 'content.post.published',
    title: post.title.slice(0, 200),
    body: body || undefined,
    data: { websiteId: website.id, postId: post.id, slug: post.slug, url },
    // Retry-safe: a customer gets the post once.
    dedupeKey: `post:${post.id}`,
    entityType: TIMELINES.post,
    entityId: post.id,
    channels: email ? ['email' as const] : [],
  };

  let created = 0;

  for (let start = 0; start < followers.length; start += BATCH) {
    created += await send(orgId, input, followers.slice(start, start + BATCH));
  }

  return created;
};

/**
 * The job: sends a post that went live to the customers who follow its website or one of its
 * categories, in their inbox and, when they asked, by email. Safe to repeat: core keeps one per
 * customer and post, and the post is marked sent at the end.
 */
export const notifySubscribers = async (orgId: string, postId: string) => {
  const found = await due(orgId, postId);

  if (!found) return;

  const byEmail = found.followers.filter((row) => row.email).map((row) => row.customerId);
  const inboxOnly = found.followers.filter((row) => !row.email).map((row) => row.customerId);

  const created =
    (await sendAll(orgId, found, byEmail, true)) + (await sendAll(orgId, found, inboxOnly, false));

  await withOrg(orgId, async (tx) => {
    const [marked] = await tx
      .update(posts)
      .set({ notifiedAt: new Date() })
      .where(and(eq(posts.id, postId), isNull(posts.notifiedAt)))
      .returning(postColumns);

    if (marked) await publishPostNotified(tx, null, marked, created);
  });
};
