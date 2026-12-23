import { enqueueJob } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, asc, eq, inArray, isNotNull, lte, sql } from 'drizzle-orm';
import { JOBS } from '#/core.ts';
import { type Tx, withOrg } from '#/db/client.ts';
import { liveSignal } from '#/db/core-functions.ts';
import type { PostStatus } from '#/db/enums.ts';
import { posts } from '#/db/schema/posts.ts';
import { announceBannerTimes } from '../banners/schedule.ts';
import { publishStatuses } from './activity.ts';
import { queueWatermark } from '../watermarks/job.ts';
import { queueNotify } from './notify.ts';
import { recordPostEvents, statusEvents } from './events.ts';
import { notTrashed, postColumns } from './query.ts';
import { inOrder, repeatWhile } from '#/sequence.ts';

type Timed = {
  id: string;
  status: PostStatus;
  scheduledAt: Date | null;
  archiveAt: Date | null;
};

/** When the post next changes by itself: a scheduled one goes live, a published one is archived. */
const nextChange = (post: Timed) => {
  if (post.status === 'scheduled') return post.scheduledAt;

  return post.status === 'published' ? post.archiveAt : null;
};

/**
 * In the change's transaction: a scheduled post needs its time, and core runs the schedule job
 * at the post's next change (`settleSchedule`). The job's cron catches any it missed.
 */
export const queueSettle = async (tx: Tx, orgId: string, post: Timed) => {
  if (post.status === 'scheduled' && !post.scheduledAt) {
    throw new ORPCError('BAD_REQUEST', { message: 'A scheduled post needs a publish time' });
  }

  const runAt = nextChange(post);

  if (!runAt) return;

  await enqueueJob(tx, {
    orgId,
    name: JOBS.settleSchedule,
    runAt,
    dedupeKey: `settle:${post.id}:${runAt.toISOString()}`,
  });
};

/** Where open post lists of a website hear that its posts changed by themselves. */
const postsTopic = (websiteId: string) => `posts.${websiteId}`;

/** Open browsers show the settled posts' new status without a reload. */
const signalChanged = async (tx: Tx, settled: { websiteId: string }[]) => {
  const websiteIds = [...new Set(settled.map((post) => post.websiteId))];

  if (websiteIds.length) await liveSignal(tx, websiteIds.map(postsTopic));
};

/** Posts settled per transaction; a bigger backlog takes more transactions. */
const BATCH = 500;

/** Batches one run settles: 50,000 posts. */
const ROUNDS = 100;

/** Scheduled posts whose time has come go live; they reach their subscribers as any first publish. */
const goLive = async (tx: Tx, orgId: string) => {
  const due = await tx
    .select({ id: posts.id, publishedAt: posts.publishedAt })
    .from(posts)
    .where(and(eq(posts.status, 'scheduled'), notTrashed, lte(posts.scheduledAt, sql`now()`)))
    .orderBy(asc(posts.scheduledAt))
    .limit(BATCH)
    .for('update', { skipLocked: true });

  if (!due.length) return 0;

  const live = await tx
    .update(posts)
    .set({
      status: 'published',
      // Live at its time, even one live before and pulled back; a late run still dates it then.
      publishedAt: posts.scheduledAt,
    })
    .where(
      inArray(
        posts.id,
        due.map((post) => post.id),
      ),
    )
    .returning(postColumns);

  const wasLive = new Set(due.filter((post) => post.publishedAt).map((post) => post.id));

  // Core queues each job in this transaction, one call at a time.
  await inOrder(live, async (post) => {
    await queueNotify(tx, orgId, post, wasLive.has(post.id));
    await queueSettle(tx, orgId, post);
    await queueWatermark(tx, orgId, post);
  });

  const moved = live.map((post) => ({ before: 'scheduled' as const, post }));

  await publishStatuses(tx, null, moved);
  await recordPostEvents(tx, orgId, null, statusEvents(moved));
  await signalChanged(tx, live);

  return due.length;
};

/** Published posts past their archive time are archived. */
const expire = async (tx: Tx, orgId: string) => {
  const due = tx
    .select({ id: posts.id })
    .from(posts)
    .where(
      and(
        eq(posts.status, 'published'),
        notTrashed,
        isNotNull(posts.archiveAt),
        lte(posts.archiveAt, sql`now()`),
      ),
    )
    .orderBy(asc(posts.archiveAt))
    .limit(BATCH)
    .for('update', { skipLocked: true });

  const archived = await tx
    .update(posts)
    .set({ status: 'archived' })
    .where(inArray(posts.id, due))
    .returning(postColumns);

  const moved = archived.map((post) => ({ before: 'published' as const, post }));

  await publishStatuses(tx, null, moved);
  await recordPostEvents(tx, orgId, null, statusEvents(moved));
  await signalChanged(tx, archived);

  return archived.length;
};

/**
 * The schedule job, for one organisation: scheduled posts whose time has come go live and
 * published posts past their archive time are archived, with the events a member's change
 * publishes, and banners that started or ended are published. Core runs it at each of those
 * times (`queueSettle`, `queueBannerTimes`) and on the manifest's cron. Safe
 * to repeat: a settled post is no longer due.
 */
export const settleSchedule = (orgId: string) =>
  // A batch per transaction; past `ROUNDS` batches the next run (the cron) carries on.
  repeatWhile(ROUNDS, async () => {
    const settled = await withOrg(orgId, async (tx) => {
      const live = await goLive(tx, orgId);
      const archived = await expire(tx, orgId);

      // Banners' dates come due on the same job (`banners/schedule.ts`).
      await announceBannerTimes(tx);

      return Math.max(live, archived);
    });

    return settled === BATCH;
  });
