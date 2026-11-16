import { ORPCError } from '@orpc/server';
import { z } from 'zod';
import { core, PERMISSIONS, TIMELINES } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { callsCore } from '#/orpc.ts';
import { requireLanguage } from '../access.ts';
import { Id } from '../inputs.ts';
import { publishPostNotified } from './activity.ts';
import { openPost } from './posts.ts';
import { settleSchedule } from './query.ts';

/** Reads the published post the member may send; a scheduled one that is due counts. */
const openPublished = (member: Parameters<typeof openPost>[1], id: string) =>
  withOrg(member.orgId, async (tx) => {
    const { website } = await openPost(tx, member, id);

    await settleSchedule(tx, website.id);

    const { post } = await openPost(tx, member, id);

    requireLanguage(member, website.language);

    if (post.status !== 'published') {
      throw new ORPCError('BAD_REQUEST', { message: 'Only a published post can be sent' });
    }

    return post;
  });

/**
 * Sends a published post, its title and excerpt, to the inbox of every customer who signs in
 * to the organisation's customer apps. Each customer gets a post once: sending it again
 * reaches only customers who signed up since.
 */
const notify = callsCore(PERMISSIONS.approve)
  .input(z.object({ id: Id }))
  .output(z.object({ created: z.int(), skipped: z.int() }))
  .handler(async ({ input, context: { member } }) => {
    const post = await openPublished(member, input.id);

    const result = await core.forOrg(member.orgId).customerNotifications.create({
      everyone: true,
      kind: 'content.post.published',
      title: post.title.slice(0, 200),
      body: post.excerpt.trim().slice(0, 2000) || undefined,
      data: { websiteId: post.websiteId, postId: post.id, slug: post.slug },
      dedupeKey: `post:${post.id}`,
      entityType: TIMELINES.post,
      entityId: post.id,
      channels: [],
    });

    if (result.created) {
      await withOrg(member.orgId, (tx) => publishPostNotified(tx, member, post, result.created));
    }

    return result;
  });

export const postNotifyProcedures = { notify };
