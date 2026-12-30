import { type NotificationInput } from '@erxes/core-contract';
import type { PluginMember } from '@erxes/plugin-sdk';
import { enqueueJob } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, eq, isNotNull, isNull, or } from 'drizzle-orm';
import { z } from 'zod';
import { core, JOBS, PERMISSIONS, REVIEW_NOTICES } from '#/core.ts';
import { TIMELINES } from '#/events.ts';
import { liveSignal } from '#/db/core-functions.ts';
import { type Tx, withOrg } from '#/db/client.ts';
import type { PostStatus } from '#/db/enums.ts';
import { postTypeAccess } from '#/db/schema/post-type-access.ts';
import { posts } from '#/db/schema/posts.ts';
import { roles, teamMembers } from '#/db/schema/team.ts';
import { websites } from '#/db/schema/websites.ts';
import { logger } from '#/logger.ts';
import { inOrder } from '#/sequence.ts';
import { notTrashed } from '../posts/query.ts';
import { membersWho } from '../team/rights.ts';
import { grantsOf } from '../team/roles.ts';

/** Each notice's title, as the manifest's translations key it; `{{title}}` is the post's. */
const REVIEW_TITLES = {
  requested: 'Review requested: {{title}}',
  approved: 'Approved: {{title}}',
  returned: 'Sent back for changes: {{title}}',
  accepted: 'Accepted: {{title}}',
} as const;

const NOTICES = ['requested', 'approved', 'returned', 'accepted'] as const;

/** The job's payload: who asked and when, kept here because the post forgets it once decided. */
export const ReviewNoticeJob = z.object({
  postId: z.string(),
  notice: z.enum(NOTICES),
  actorUserId: z.string(),
  requesterId: z.string(),
  requestedAt: z.string(),
});

type ReviewNoticeJob = z.infer<typeof ReviewNoticeJob>;

/** Live topic: the website's review queue changed. */
export const reviewsTopic = (websiteId: string) => `post-reviews.${websiteId}`;

/** The review's columns once it ends: no request, editor or acceptance. */
export const noReview = {
  reviewRequestedAt: null,
  reviewRequestedBy: null,
  reviewerId: null,
  reviewAcceptedAt: null,
} as const;

/** A post that leaves draft is no longer waiting: its review, and any note, end with it. */
export const reviewEnded = (status: PostStatus | undefined) =>
  status && status !== 'draft' ? { ...noReview, reviewNote: '' } : {};

/**
 * The waiting posts a member sees in For review: those sent to them, to any editor, or by them.
 * A post sent to one editor stays out of the others' queue.
 */
export const waitingFor = (userId: string) =>
  and(
    isNotNull(posts.reviewRequestedAt),
    or(isNull(posts.reviewerId), eq(posts.reviewerId, userId), eq(posts.reviewRequestedBy, userId)),
  );

/** In the change's transaction: core tells the members the notice is for. */
export const queueReviewNotice = (tx: Tx, orgId: string, job: ReviewNoticeJob) =>
  enqueueJob(tx, {
    orgId,
    name: JOBS.reviewNotice,
    payload: job,
    dedupeKey: `${job.notice}:${job.postId}:${job.requestedAt}`,
  });

type Reviewed = {
  id: string;
  websiteId: string;
  reviewRequestedAt: Date | null;
  reviewRequestedBy: string | null;
};

/**
 * After an editor's status change: each post that was waiting and left draft was approved, and
 * its writer hears so. `changed` pairs each post as it was with its new status.
 */
export const approveReviews = async (
  tx: Tx,
  member: PluginMember,
  changed: { before: Reviewed; status: PostStatus }[],
) => {
  const approved = changed.filter(
    ({ before, status }) => status !== 'draft' && before.reviewRequestedAt,
  );

  await inOrder(approved, async ({ before }) => {
    await queueReviewNotice(tx, member.orgId, {
      postId: before.id,
      notice: 'approved',
      actorUserId: member.userId,
      requesterId: before.reviewRequestedBy ?? '',
      requestedAt: before.reviewRequestedAt?.toISOString() ?? '',
    });
  });

  const websiteIds = [...new Set(approved.map(({ before }) => before.websiteId))];

  if (websiteIds.length) await liveSignal(tx, websiteIds.map(reviewsTopic));
};

/**
 * The editors who can open and publish the website's posts: owners, and active members whose
 * content role approves and works on everyone's posts, who may open the website; with `typeId`
 * (`posts.type`), only those it doesn't limit to other post types.
 */
export const editorsOf = async (
  orgId: string,
  website: { id: string; accessPolicy: string; memberIds: string[] },
  typeId?: string,
) => {
  const team = await withOrg(orgId, (tx) =>
    tx
      .select({
        userId: teamMembers.userId,
        key: roles.key,
        permissions: roles.permissions,
        typeIds: postTypeAccess.typeIds,
      })
      .from(teamMembers)
      .innerJoin(roles, eq(roles.id, teamMembers.roleId))
      .leftJoin(
        postTypeAccess,
        and(
          eq(postTypeAccess.userId, teamMembers.userId),
          eq(postTypeAccess.websiteId, website.id),
        ),
      ),
  );

  const approvers = team
    .filter((member) => {
      if (typeId && member.typeIds && !member.typeIds.includes(typeId)) return false;

      const grants = grantsOf(member);

      return grants.includes(PERMISSIONS.approve) && grants.includes(PERMISSIONS.allAuthors);
    })
    .map((member) => member.userId);

  // Owners hold every permission in core, so any one lists them; inactive members are left out.
  const [owners, active] = await Promise.all([
    membersWho(orgId, PERMISSIONS.approve).then((users) =>
      users.filter((user) => user.role === 'owner').map((user) => user.id),
    ),
    approvers.length
      ? core
          .forOrg(orgId)
          .users.list({ ids: approvers.join(','), isActive: true, limit: approvers.length })
          .then((page) => new Set(page.data.map((user) => user.id)))
      : new Set<string>(),
  ]);

  const opens = (userId: string) =>
    website.accessPolicy === 'open' || website.memberIds.includes(userId);

  return [...new Set([...approvers.filter((id) => active.has(id) && opens(id)), ...owners])];
};

/** The post, and its website's access, as the job finds them. */
const postOf = (orgId: string, postId: string) =>
  withOrg(orgId, async (tx) => {
    const [found] = await tx
      .select({
        post: {
          id: posts.id,
          websiteId: posts.websiteId,
          type: posts.type,
          title: posts.title,
          reviewRequestedAt: posts.reviewRequestedAt,
          reviewerId: posts.reviewerId,
          reviewNote: posts.reviewNote,
        },
        website: {
          id: websites.id,
          accessPolicy: websites.accessPolicy,
          memberIds: websites.memberIds,
        },
      })
      .from(posts)
      .innerJoin(websites, eq(websites.id, posts.websiteId))
      .where(and(eq(posts.id, postId), notTrashed));

    return found;
  });

const recipientsOf = async (
  orgId: string,
  job: ReviewNoticeJob,
  found: NonNullable<Awaited<ReturnType<typeof postOf>>>,
) => {
  if (job.notice !== 'requested') return job.requesterId ? [job.requesterId] : [];

  // Withdrawn, decided or asked again since: this request no longer waits.
  if (found.post.reviewRequestedAt?.toISOString() !== job.requestedAt) return [];

  // Sent to one editor: only they hear it.
  if (found.post.reviewerId) return [found.post.reviewerId];

  return editorsOf(orgId, found.website, found.post.type);
};

const isCode = (error: unknown, code: string) => error instanceof ORPCError && error.code === code;

/**
 * Core's `posts.review-notice` job: notifies the editors of a request, or the writer of an
 * editor's decision. Safe to repeat: core keeps one notification per member and request.
 */
export const sendReviewNotice = async (orgId: string, payload: unknown) => {
  const job = ReviewNoticeJob.parse(payload);
  const found = await postOf(orgId, job.postId);

  if (!found) return;

  const userIds = (await recipientsOf(orgId, job, found)).filter((id) => id !== job.actorUserId);

  if (!userIds.length) return;

  const { post } = found;
  const title = REVIEW_TITLES[job.notice].replace('{{title}}', post.title);

  const input: NotificationInput = {
    userIds,
    kind: REVIEW_NOTICES[job.notice],
    title: title.slice(0, 200),
    body: job.notice === 'returned' ? post.reviewNote.slice(0, 2000) || undefined : undefined,
    link: `/content/cms/${post.websiteId}/posts/detail/${post.id}`,
    data: {
      text: { title: REVIEW_TITLES[job.notice], values: { title: post.title } },
      websiteId: post.websiteId,
      postId: post.id,
    },
    priority: 'normal',
    dedupeKey: `${REVIEW_NOTICES[job.notice]}:${post.id}:${job.requestedAt}`,
    entityType: TIMELINES.post,
    entityId: post.id,
    actorUserId: job.actorUserId,
  };

  const notifications = core.forOrg(orgId).notifications;

  await notifications.create(input).catch(async (error: unknown) => {
    // The editor who acted left the team: the notice goes out with no sender.
    if (isCode(error, 'INVALID_ACTOR')) {
      return notifications.create({ ...input, actorUserId: undefined });
    }

    // The writer left the team: no one is left to tell.
    if (isCode(error, 'INVALID_RECIPIENT') && job.notice !== 'requested') {
      logger.info({ orgId, postId: post.id, notice: job.notice }, 'review notice has no recipient');

      return { created: 0, skipped: 1 };
    }

    throw error;
  });
};
