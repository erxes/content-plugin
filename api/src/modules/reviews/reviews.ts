import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, count, eq } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { liveSignal } from '#/db/core-functions.ts';
import type { Tx } from '#/db/client.ts';
import { posts } from '#/db/schema/posts.ts';
import { reads, writes } from '#/orpc.ts';
import { isOwner, openWebsite, requireAny } from '../access.ts';
import { visibleOn } from '../post-scope.ts';
import { Id } from '../inputs.ts';
import { requireNewsroom } from '../newsroom.ts';
import { openPost } from '../posts/open.ts';
import { recordActivity } from '../activity-log/record.ts';
import { notTrashed, Post, postColumns, typeIdOf } from '../posts/query.ts';
import { editorsOf, noReview, queueReviewNotice, reviewsTopic, waitingFor } from './notices.ts';

type Row = typeof posts.$inferSelect;

/** The post as the activity log names it. */
const postObject = ({ id, websiteId, title }: z.infer<typeof Post>) => ({
  websiteId,
  objectType: 'post' as const,
  objectId: id,
  objectName: title,
});

const setReview = async (tx: Tx, id: string, review: Partial<Row>) => {
  const [post] = await tx
    .update(posts)
    .set({ ...review, updatedAt: new Date() })
    .where(eq(posts.id, id))
    .returning(postColumns);

  if (!post) throw new ORPCError('NOT_FOUND', { message: 'No such post' });

  await liveSignal(tx, [reviewsTopic(post.websiteId)]);

  return post;
};

/** Refuses an editor other than the one the post was sent to; an owner may step in. */
const requireReviewer = (post: Pick<Row, 'reviewerId'>, member: PluginMember) => {
  if (post.reviewerId && post.reviewerId !== member.userId && !isOwner(member)) {
    throw new ORPCError('FORBIDDEN', { message: 'This post was sent to another editor' });
  }
};

/**
 * A writer asks the website's editors to publish their draft, or only `reviewerId`, one of them;
 * asking again changes nothing.
 */
const request = writes(PERMISSIONS.view)
  .route({
    summary: 'Asks the editors, or one of them, to review and publish a draft; they are notified',
  })
  .input(z.object({ id: Id, reviewerId: Id.optional() }))
  .output(Post)
  .handler(async ({ input, context: { tx, member } }) => {
    requireAny(
      member,
      PERMISSIONS.submit,
      PERMISSIONS.publish,
      PERMISSIONS.edit,
      PERMISSIONS.approve,
    );

    const { post, website } = await openPost(tx, member, input.id, { lock: true });

    // A request already sent before the website became a company's can still be answered.
    requireNewsroom(website, 'The review step');

    if (post.status !== 'draft') {
      throw new ORPCError('BAD_REQUEST', { message: 'Only a draft waits for review' });
    }

    if (post.reviewRequestedAt) return post;

    if (input.reviewerId) {
      const reviewers = await editorsOf(member.orgId, website, post.type);

      if (!reviewers.includes(input.reviewerId)) {
        throw new ORPCError('BAD_REQUEST', { message: 'Only an editor of the website reviews it' });
      }
    }

    const now = new Date();

    const requested = await setReview(tx, post.id, {
      reviewRequestedAt: now,
      reviewRequestedBy: member.userId,
      reviewerId: input.reviewerId ?? null,
      reviewAcceptedAt: null,
      firstSentAt: post.firstSentAt ?? now,
      reviewNote: '',
    });

    await recordActivity(tx, member, [{ ...postObject(requested), action: 'review_requested' }]);
    await queueReviewNotice(tx, member.orgId, {
      postId: post.id,
      notice: 'requested',
      actorUserId: member.userId,
      requesterId: member.userId,
      requestedAt: requested.reviewRequestedAt?.toISOString() ?? '',
    });

    return requested;
  });

/** The writer, or an editor, takes the request back; the post stays a draft. */
const withdraw = writes(PERMISSIONS.view)
  .route({ summary: 'Takes back a review request; the post stays a draft' })
  .input(z.object({ id: Id }))
  .output(Post)
  .handler(async ({ input, context: { tx, member } }) => {
    const { post } = await openPost(tx, member, input.id, { lock: true });

    if (!post.reviewRequestedAt) return post;

    // Once an editor took it on, only an editor, or an owner, takes it back.
    if ((post.reviewRequestedBy !== member.userId || post.reviewAcceptedAt) && !isOwner(member)) {
      requireAny(member, PERMISSIONS.approve);
    }

    const withdrawn = await setReview(tx, post.id, noReview);

    await recordActivity(tx, member, [{ ...postObject(withdrawn), action: 'review_withdrawn' }]);

    return withdrawn;
  });

/** An editor sends the draft back with what to change; its writer is notified. */
const sendBack = writes(PERMISSIONS.approve)
  .route({ summary: 'Sends a draft waiting for review back to its writer, with what to change' })
  .input(z.object({ id: Id, note: z.string().trim().min(1).max(2000) }))
  .output(Post)
  .handler(async ({ input, context: { tx, member } }) => {
    const { post } = await openPost(tx, member, input.id, { lock: true });

    if (!post.reviewRequestedAt) {
      throw new ORPCError('BAD_REQUEST', { message: 'This post is not waiting for review' });
    }

    requireReviewer(post, member);

    const returned = await setReview(tx, post.id, { ...noReview, reviewNote: input.note });

    await recordActivity(tx, member, [
      { ...postObject(returned), action: 'sent_back', details: { note: input.note } },
    ]);
    await queueReviewNotice(tx, member.orgId, {
      postId: post.id,
      notice: 'returned',
      actorUserId: member.userId,
      requesterId: post.reviewRequestedBy ?? '',
      requestedAt: post.reviewRequestedAt.toISOString(),
    });

    return returned;
  });

/**
 * An editor takes on a waiting post: it becomes theirs alone, and its writer is told. They then
 * publish it or send it back, as before.
 */
const accept = writes(PERMISSIONS.approve)
  .route({ summary: 'An editor takes on a draft waiting for review; its writer is notified' })
  .input(z.object({ id: Id }))
  .output(Post)
  .handler(async ({ input, context: { tx, member } }) => {
    const { post } = await openPost(tx, member, input.id, { lock: true });

    if (!post.reviewRequestedAt) {
      throw new ORPCError('BAD_REQUEST', { message: 'This post is not waiting for review' });
    }

    requireReviewer(post, member);

    if (post.reviewAcceptedAt) return post;

    const accepted = await setReview(tx, post.id, {
      reviewerId: member.userId,
      reviewAcceptedAt: new Date(),
    });

    await recordActivity(tx, member, [{ ...postObject(accepted), action: 'review_accepted' }]);
    await queueReviewNotice(tx, member.orgId, {
      postId: post.id,
      notice: 'accepted',
      actorUserId: member.userId,
      requesterId: post.reviewRequestedBy ?? '',
      requestedAt: post.reviewRequestedAt.toISOString(),
    });

    return accepted;
  });

/** The members a writer may send the website's drafts, or its drafts of a type, to: its editors. */
const editors = reads(PERMISSIONS.view)
  .route({
    summary:
      'Lists the members who may review and publish the website’s posts, or its posts of one `type`',
  })
  .input(
    z.object({
      websiteId: Id,
      /** `post`, or the code of one of the website's post types. */
      type: z.string().trim().min(1).max(100).optional(),
    }),
  )
  .output(z.object({ userIds: z.array(z.string()) }))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);

    const typeId = input.type && (await typeIdOf(tx, website.id, input.type));

    return { userIds: await editorsOf(member.orgId, website, typeId) };
  });

/** How many of the website's posts the member sees wait for review: the sidebar's count. */
const waiting = reads(PERMISSIONS.view)
  .route({ summary: "Counts a website's posts waiting for review that the member can see" })
  .input(z.object({ websiteId: Id }))
  .output(z.object({ count: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    await openWebsite(tx, member, input.websiteId);

    const [row] = await tx
      .select({ count: count() })
      .from(posts)
      .where(
        and(
          eq(posts.websiteId, input.websiteId),
          waitingFor(member.userId),
          notTrashed,
          await visibleOn(tx, member, input.websiteId),
        ),
      );

    return { count: row?.count ?? 0 };
  });

export const reviewProcedures = { request, withdraw, accept, sendBack, editors, count: waiting };
