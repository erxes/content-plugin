import type { PluginMember } from '@erxes/plugin-sdk';
import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, count, desc, eq, ilike, inArray, or } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { COMMENT_STATUSES, type CommentStatus } from '#/db/enums.ts';
import { comments } from '#/db/schema/comments.ts';
import { posts } from '#/db/schema/posts.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite } from '../access.ts';
import { recordActivity } from '../activity-log/record.ts';
import { BatchIds, Id, Paging } from '../inputs.ts';
import { columnsOf } from '../outputs.ts';
import { postScopes, visibleOn, visiblePosts } from '../post-scope.ts';
import { publishPostsCommented } from '../posts/activity.ts';
import { openPost } from '../posts/open.ts';
import { notTrashed } from '../posts/query.ts';
import { signalComments } from './live.ts';

const columns = columnsOf(comments);

export const commentColumns = columns;

export const Comment = createSelectSchema(comments).omit({ orgId: true });

export type Comment = z.infer<typeof Comment>;

/** Plain text; the website shows its line breaks. */
export const CommentText = z.string().trim().min(1).max(5000);

const COMMENT_FIELDS = {
  'subject.status': { type: 'select', expr: comments.status },
  'subject.content': { type: 'text', expr: comments.content },
  'subject.authorName': { type: 'text', expr: comments.authorName },
  'subject.authorKind': { type: 'select', expr: comments.authorKind },
  'subject.postTitle': { type: 'text', expr: posts.title },
  'subject.createdAt': { type: 'date', expr: comments.createdAt },
} satisfies FilterFields;

/** A moderator sees the comments of the posts they may see. */
const onVisiblePosts = async (tx: Tx, member: PluginMember, websiteId: string) =>
  and(eq(comments.websiteId, websiteId), notTrashed, await visibleOn(tx, member, websiteId));

const list = reads(PERMISSIONS.comments)
  .route({
    summary:
      "Lists the comments on a website's posts, newest first, by search or filter, each with its post's title",
  })
  .input(
    Paging.extend({
      websiteId: Id,
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
    }),
  )
  .output(
    z.object({
      comments: z.array(Comment.extend({ postTitle: z.string() })),
      totalCount: z.number(),
    }),
  )
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const pattern = input.search ? `%${escapeLike(input.search)}%` : undefined;

    const where = and(
      await onVisiblePosts(tx, member, website.id),
      pattern
        ? or(
            ilike(comments.content, pattern),
            ilike(comments.authorName, pattern),
            ilike(comments.authorEmail, pattern),
          )
        : undefined,
      compileFilter(COMMENT_FIELDS, input.filter, { me: member.userId }),
    );

    const rows = await tx
      .select({ ...columns, postTitle: posts.title })
      .from(comments)
      .innerJoin(posts, eq(posts.id, comments.postId))
      .where(where)
      .orderBy(desc(comments.createdAt), desc(comments.id))
      .limit(input.perPage)
      .offset((input.page - 1) * input.perPage);

    const [total] = await tx
      .select({ value: count() })
      .from(comments)
      .innerJoin(posts, eq(posts.id, comments.postId))
      .where(where);

    return { comments: rows, totalCount: total?.value ?? 0 };
  });

const pending = reads(PERMISSIONS.comments)
  .route({ summary: 'Counts the comments on a website that wait for a moderator' })
  .input(z.object({ websiteId: Id }))
  .output(z.object({ count: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);

    const [total] = await tx
      .select({ value: count() })
      .from(comments)
      .innerJoin(posts, eq(posts.id, comments.postId))
      .where(and(await onVisiblePosts(tx, member, website.id), eq(comments.status, 'pending')));

    return { count: total?.value ?? 0 };
  });

/** The comments, all on posts of websites the member may work on, or none. */
const openComments = async (tx: Tx, member: PluginMember, asked: string[]) => {
  const ids = [...new Set(asked)];

  const found = await tx
    .select({ ...columns, postTitle: posts.title })
    .from(comments)
    .innerJoin(posts, eq(posts.id, comments.postId))
    .where(
      and(
        inArray(comments.id, ids),
        notTrashed,
        visiblePosts(member, await postScopes(tx, member)),
      ),
    )
    .for('update', { of: comments });

  if (found.length !== ids.length) {
    throw new ORPCError('NOT_FOUND', { message: 'No such comment' });
  }

  const websiteIds = [...new Set(found.map((comment) => comment.websiteId))];

  await Promise.all(websiteIds.map((websiteId) => openWebsite(tx, member, websiteId)));

  return { found, ids, websiteIds };
};

const LOGGED = {
  approved: 'approved',
  spam: 'marked_spam',
  pending: 'unpublished',
} as const satisfies Record<CommentStatus, string>;

/** The start of the comment, which names it in the activity log. */
const objectOf = ({ id, websiteId, content }: Pick<Comment, 'id' | 'websiteId' | 'content'>) => ({
  websiteId,
  objectType: 'comment' as const,
  objectId: id,
  objectName: content.replaceAll(/\s+/gu, ' ').slice(0, 100),
});

/** Moves the comments, and tells the website of the posts that show new ones. */
const moveTo = async (tx: Tx, member: PluginMember, asked: string[], status: CommentStatus) => {
  const { found, websiteIds } = await openComments(tx, member, asked);
  const moved = found.filter((comment) => comment.status !== status);

  if (!moved.length) return found.length;

  await tx
    .update(comments)
    .set({ status, updatedAt: new Date() })
    .where(
      inArray(
        comments.id,
        moved.map((comment) => comment.id),
      ),
    );
  await recordActivity(
    tx,
    member,
    moved.map((comment) => ({ ...objectOf(comment), action: LOGGED[status] })),
  );

  if (status === 'approved') await publishPostsCommented(tx, member, moved);

  await Promise.all(websiteIds.map((websiteId) => signalComments(tx, websiteId)));

  return found.length;
};

const setStatus = writes(PERMISSIONS.comments)
  .route({
    summary:
      'Approves up to 500 comments, marks them as spam or takes them back to waiting, all or none',
  })
  .input(z.object({ ids: BatchIds, status: z.enum(COMMENT_STATUSES) }))
  .output(z.object({ count: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => ({
    count: await moveTo(tx, member, input.ids, input.status),
  }));

const remove = writes(PERMISSIONS.comments)
  .route({ summary: 'Deletes up to 500 comments forever with the replies to them, all or none' })
  .input(z.object({ ids: BatchIds }))
  .output(z.object({ count: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const { found, ids, websiteIds } = await openComments(tx, member, input.ids);

    await tx.delete(comments).where(inArray(comments.id, ids));
    await recordActivity(
      tx,
      member,
      found.map((comment) => ({ ...objectOf(comment), action: 'deleted' })),
    );
    await Promise.all(websiteIds.map((websiteId) => signalComments(tx, websiteId)));

    return { count: found.length };
  });

/** A reply under a comment, or under the one a reply answers: replies are one level deep. */
export const parentOf = (comment: Pick<Comment, 'id' | 'parentId'>) =>
  comment.parentId ?? comment.id;

const reply = writes(PERMISSIONS.comments)
  .route({
    summary:
      'Answers a comment as the member, under their name; a comment still waiting is approved with it',
  })
  .input(z.object({ id: Id, content: CommentText }))
  .output(Comment)
  .handler(async ({ input, context: { tx, member } }) => {
    const { found } = await openComments(tx, member, [input.id]);
    const [answered] = found;

    if (!answered) throw new ORPCError('NOT_FOUND', { message: 'No such comment' });

    const { post } = await openPost(tx, member, answered.postId);

    await moveTo(tx, member, [answered.id], 'approved');

    const [added] = await tx
      .insert(comments)
      .values({
        orgId: member.orgId,
        websiteId: answered.websiteId,
        postId: answered.postId,
        parentId: parentOf(answered),
        authorKind: 'member',
        authorId: member.userId,
        // Read from the member's profile where it shows.
        authorName: '',
        content: input.content,
        status: 'approved',
      })
      .returning(columns);

    if (!added) throw new ORPCError('INTERNAL_SERVER_ERROR');

    await recordActivity(tx, member, [{ ...objectOf(added), action: 'created' }]);
    await publishPostsCommented(tx, member, [{ ...added, postTitle: post.title }]);

    return added;
  });

export const commentProcedures = { list, pending, setStatus, remove, reply };
