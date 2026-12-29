import { ORPCError } from '@orpc/server';
import { and, asc, count, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { core } from '#/core.ts';
import { type Tx, withOrg } from '#/db/client.ts';
import type { CommentStatus } from '#/db/enums.ts';
import { comments } from '#/db/schema/comments.ts';
import { posts } from '#/db/schema/posts.ts';
import { websites } from '#/db/schema/websites.ts';
import type { Website } from '../access.ts';
import { Comment, commentColumns, CommentText, parentOf } from '../comments/comments.ts';
import { signalComments } from '../comments/live.ts';
import { publishPostsCommented } from '../posts/activity.ts';
import { notTrashed } from '../posts/query.ts';
import { memberBylines } from './authors.ts';
import { publicUrlOf } from './file-urls.ts';
import { type Site, siteCallsCore, siteReads } from './site.ts';

/** A comment as readers see it: never an email address or who the customer is. */
const PublicComment = Comment.pick({
  id: true,
  postId: true,
  parentId: true,
  authorKind: true,
  authorName: true,
  content: true,
  status: true,
  createdAt: true,
}).extend({
  /** A team member's profile photo; null for anyone else. */
  authorAvatarUrl: z.string().nullable(),
});

const requireComments = (website: Pick<Website, 'allowComments'>) => {
  if (!website.allowComments) {
    throw new ORPCError('FORBIDDEN', { message: 'This website takes no comments' });
  }
};

const publishedPost = async (tx: Tx, websiteId: string, id: string) => {
  const [post] = await tx
    .select({ id: posts.id, title: posts.title, commentsOpen: posts.commentsOpen })
    .from(posts)
    .where(
      and(
        eq(posts.id, id),
        eq(posts.websiteId, websiteId),
        eq(posts.status, 'published'),
        notTrashed,
      ),
    );

  if (!post) throw new ORPCError('NOT_FOUND', { message: 'No such post' });

  return post;
};

/** Team members' names and photos come from their profiles. */
const presented = async (orgId: string, rows: Comment[]) => {
  const bylines = await memberBylines(
    orgId,
    rows.flatMap((row) => (row.authorKind === 'member' && row.authorId ? [row.authorId] : [])),
  );

  return rows.map((row) => {
    const byline = row.authorKind === 'member' ? bylines.get(row.authorId ?? '') : undefined;

    return {
      ...row,
      authorName: byline?.name ?? row.authorName,
      authorAvatarUrl: byline?.avatarUrl ? publicUrlOf(orgId, byline.avatarUrl) : null,
    };
  });
};

const list = siteReads
  .route({
    method: 'GET',
    path: '/posts/{id}/comments',
    summary: "A post's approved comments",
    description:
      '`comments` are the newest first, a page at a time; `replies` are all the answers to those, oldest first, each naming its comment in `parentId`. `content` is plain text.',
  })
  .input(
    z.object({
      id: z.string().min(1).max(100),
      page: z.coerce.number().int().min(1).default(1),
      perPage: z.coerce.number().int().min(1).max(100).default(20),
    }),
  )
  .output(
    z.object({
      comments: z.array(PublicComment),
      replies: z.array(PublicComment),
      /** The comments, without the replies. */
      totalCount: z.number(),
    }),
  )
  .handler(async ({ input, context: { tx, website } }) => {
    requireComments(website);

    const post = await publishedPost(tx, website.id, input.id);
    const approved = and(eq(comments.postId, post.id), eq(comments.status, 'approved'));
    const top = and(approved, isNull(comments.parentId));

    const rows = await tx
      .select(commentColumns)
      .from(comments)
      .where(top)
      .orderBy(desc(comments.createdAt), desc(comments.id))
      .limit(input.perPage)
      .offset((input.page - 1) * input.perPage);

    const [total] = await tx.select({ value: count() }).from(comments).where(top);

    const replies = rows.length
      ? await tx
          .select(commentColumns)
          .from(comments)
          .where(
            and(
              approved,
              inArray(
                comments.parentId,
                rows.map((row) => row.id),
              ),
            ),
          )
          .orderBy(asc(comments.createdAt), asc(comments.id))
      : [];

    return {
      comments: await presented(website.orgId, rows),
      replies: await presented(website.orgId, replies),
      totalCount: total?.value ?? 0,
    };
  });

const NewComment = z.object({
  id: z.string().min(1).max(100),
  content: CommentText,
  /** The comment it answers. */
  parentId: z.string().min(1).max(100).optional(),
  /** A visitor's name when they aren't signed in; a customer's is on their profile. */
  name: z.string().trim().min(1).max(100).optional(),
  /** A visitor's email, which only moderators see. */
  email: z.email().max(200).optional(),
});

type NewComment = z.infer<typeof NewComment>;

/** More links than this and the comment is spam until a moderator says otherwise. */
const MAX_LINKS = 2;

const firstStatus = (website: Pick<Website, 'commentApproval'>, content: string): CommentStatus => {
  if ((content.match(/https?:\/\/|www\./giu) ?? []).length > MAX_LINKS) return 'spam';

  return website.commentApproval ? 'pending' : 'approved';
};

/** The comment answered, if readers see it on this post. */
const answeredBy = async (tx: Tx, postId: string, parentId: string | undefined) => {
  if (!parentId) return null;

  const [parent] = await tx
    .select({ id: comments.id, parentId: comments.parentId })
    .from(comments)
    .where(
      and(eq(comments.id, parentId), eq(comments.postId, postId), eq(comments.status, 'approved')),
    );

  if (!parent) throw new ORPCError('NOT_FOUND', { message: 'No such comment' });

  return parentOf(parent);
};

/** Refuses the same words on the same post within ten minutes: a double click, or a bot. */
const requireNew = async (tx: Tx, postId: string, content: string) => {
  const [same] = await tx
    .select({ id: comments.id })
    .from(comments)
    .where(
      and(
        eq(comments.postId, postId),
        eq(comments.content, content),
        gt(comments.createdAt, sql`now() - interval '10 minutes'`),
      ),
    )
    .limit(1);

  if (same) throw new ORPCError('CONFLICT', { message: 'This comment was sent already' });
};

interface Commenter {
  authorKind: 'customer' | 'guest';
  authorId: string | null;
  authorName: string;
}

const addComment = (site: Site, input: NewComment, author: Commenter) =>
  withOrg(site.orgId, async (tx) => {
    const [website] = await tx.select().from(websites).where(eq(websites.id, site.websiteId));

    if (!website) throw new ORPCError('UNAUTHORIZED', { message: 'Invalid portal token' });

    requireComments(website);

    if (author.authorKind === 'guest' && !website.guestComments) {
      throw new ORPCError('UNAUTHORIZED', { message: 'Sign in to comment' });
    }

    const post = await publishedPost(tx, website.id, input.id);

    if (!post.commentsOpen) {
      throw new ORPCError('FORBIDDEN', { message: 'Comments are closed on this post' });
    }

    const parentId = await answeredBy(tx, post.id, input.parentId);

    await requireNew(tx, post.id, input.content);

    const [added] = await tx
      .insert(comments)
      .values({
        ...author,
        orgId: site.orgId,
        websiteId: website.id,
        postId: post.id,
        parentId,
        authorEmail: input.email ?? '',
        content: input.content,
        status: firstStatus(website, input.content),
      })
      .returning(commentColumns);

    if (!added) throw new ORPCError('INTERNAL_SERVER_ERROR');

    if (added.status === 'approved') {
      await publishPostsCommented(tx, null, [{ ...added, postTitle: post.title }]);
    }

    await signalComments(tx, website.id);

    return added;
  });

/** The name on the customer's profile in core. */
const customerName = async (orgId: string, id: string) => {
  const { firstName, lastName } = await core.forOrg(orgId).customers.get({ id });

  return [firstName, lastName].filter(Boolean).join(' ');
};

const create = siteCallsCore
  .route({
    method: 'POST',
    path: '/posts/{id}/comments',
    summary: 'Add a comment to a post',
    description:
      "With a customer token it is the customer's; without one, `name` is needed and the website must take visitors' comments. `status` says what became of it: `approved` shows now, `pending` waits for a moderator. A server names the visitor in `X-Visitor-Ip`, as each visitor may send 5 a minute.",
  })
  .input(NewComment)
  .output(PublicComment)
  .handler(async ({ input, context: { site } }) => {
    const { customer } = site;
    const name = (customer && (await customerName(site.orgId, customer.customerId))) || input.name;

    if (!name) throw new ORPCError('BAD_REQUEST', { message: 'Give a name' });

    const added = await addComment(site, input, {
      authorKind: customer ? 'customer' : 'guest',
      authorId: customer?.customerId ?? null,
      authorName: name,
    });

    // A spammer hears nothing different from anyone who waits.
    return {
      ...added,
      status: added.status === 'spam' ? ('pending' as const) : added.status,
      authorAvatarUrl: null,
    };
  });

export const publicComments = { comments: { list, create } };
