import type { PluginMember } from '@erxes/plugin-sdk';
import { and, asc, inArray, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { type Tx, withOrg } from '#/db/client.ts';
import { liveSignal } from '#/db/core-functions.ts';
import { posts } from '#/db/schema/posts.ts';
import { writes } from '#/orpc.ts';
import { inOrder, repeatWhile } from '#/sequence.ts';
import type { Actor } from '../activity.ts';
import { Id } from '../inputs.ts';
import { Removed } from '../outputs.ts';
import { removeLocks } from '../locks/editors.ts';
import { reviewsTopic } from '../reviews/notices.ts';
import { removeTranslations } from '../translations/fields.ts';
import { queueWatermark } from '../watermarks/job.ts';
import { publishPostsDeleted } from './activity.ts';
import { eventsFor, recordPostEvents } from './events.ts';
import { queueNotify } from './notify.ts';
import { openAll } from './open.ts';
import { inTrash, type Post, postColumns } from './query.ts';
import { queueSettle } from './schedule.ts';

// The Trash: a deleted post stays there, hidden everywhere else, until a member restores it or
// deletes it forever, or core's job deletes it 30 days on (`purgeTrash`).

/** Days a post stays in the Trash before the job deletes it forever. */
const TRASH_DAYS = 30;

const Ids = z.object({ ids: z.array(Id).min(1).max(500) });

type Gone = Pick<Post, 'id' | 'websiteId' | 'title' | 'authorKind' | 'authorId'>;

/** The review queues of the posts' websites count them again, or no longer. */
const signalReviews = (tx: Tx, moved: { websiteId: string }[]) =>
  liveSignal(tx, [...new Set(moved.map((post) => reviewsTopic(post.websiteId)))]);

/** Moves the posts to the Trash as the member did; they keep their slugs, numbers and translations. */
const trash = async (tx: Tx, member: PluginMember, ids: string[]) => {
  const { ids: found } = await openAll(tx, member, ids);

  const moved = await tx
    .update(posts)
    .set({ deletedAt: new Date(), deletedBy: member.userId })
    .where(inArray(posts.id, found))
    .returning(postColumns);

  await removeLocks(tx, 'post', found);
  await recordPostEvents(tx, member.orgId, member.userId, eventsFor('trashed', moved));
  await signalReviews(tx, moved);

  return moved.length;
};

/** Deletes the posts with their translations for good, as the member or core's job did. */
const destroy = async (tx: Tx, orgId: string, actor: Actor, gone: Gone[]) => {
  const ids = gone.map((post) => post.id);

  await removeTranslations(tx, 'post', ids);
  await removeLocks(tx, 'post', ids);
  await tx.delete(posts).where(inArray(posts.id, ids));
  // The events name the post without a key to it, so they stay.
  await recordPostEvents(tx, orgId, actor?.userId ?? null, eventsFor('deleted', gone));
  await publishPostsDeleted(tx, actor, gone);
};

const remove = writes(PERMISSIONS.delete)
  .route({ summary: 'Moves a post to the Trash, where it can be restored for 30 days' })
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    await trash(tx, member, [input.id]);

    return { id: input.id };
  });

const removeMany = writes(PERMISSIONS.delete)
  .route({
    summary:
      'Moves up to 500 posts to the Trash, all or none: one the member may not delete stops the whole call',
  })
  .input(Ids)
  .output(z.object({ deletedCount: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => ({
    deletedCount: await trash(tx, member, input.ids),
  }));

/** Back from the Trash as they were: a scheduled post's time and a live post's jobs run again. */
const restore = writes(PERMISSIONS.delete)
  .route({ summary: 'Restores up to 500 posts from the Trash, all or none, as they were' })
  .input(Ids)
  .output(z.object({ ids: z.array(z.string()) }))
  .handler(async ({ input, context: { tx, member } }) => {
    const { ids } = await openAll(tx, member, input.ids, { trashed: true });

    const restored = await tx
      .update(posts)
      .set({ deletedAt: null, deletedBy: null })
      .where(inArray(posts.id, ids))
      .returning(postColumns);

    // Core queues each job in this transaction, one call at a time.
    await inOrder(restored, async (post) => {
      await queueNotify(tx, member.orgId, post, false);
      await queueSettle(tx, member.orgId, post);
      await queueWatermark(tx, member.orgId, post);
    });

    await recordPostEvents(tx, member.orgId, member.userId, eventsFor('restored', restored));
    await signalReviews(tx, restored);

    return { ids };
  });

const purge = writes(PERMISSIONS.delete)
  .route({
    summary: 'Deletes up to 500 posts in the Trash forever, with their translations, all or none',
  })
  .input(Ids)
  .output(z.object({ deletedCount: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const { found } = await openAll(tx, member, input.ids, { trashed: true });

    await destroy(tx, member.orgId, member, found);

    return { deletedCount: found.length };
  });

/** Posts deleted per transaction; a bigger backlog takes more transactions. */
const BATCH = 500;

/** Batches one run deletes: 50,000 posts. */
const ROUNDS = 100;

/**
 * Core's `posts.purge-trash` job, on the manifest's cron: deletes forever the organisation's
 * posts in the Trash for `TRASH_DAYS`, recording each as deleted by no one. Safe to repeat.
 */
export const purgeTrash = (orgId: string) =>
  repeatWhile(ROUNDS, () =>
    withOrg(orgId, async (tx) => {
      const due = await tx
        .select(postColumns)
        .from(posts)
        .where(
          and(inTrash, lte(posts.deletedAt, sql`now() - make_interval(days => ${TRASH_DAYS})`)),
        )
        .orderBy(asc(posts.deletedAt))
        .limit(BATCH)
        .for('update', { skipLocked: true });

      if (due.length) await destroy(tx, orgId, null, due);

      return due.length === BATCH;
    }),
  );

export const postTrashProcedures = { remove, removeMany, restore, purge };
