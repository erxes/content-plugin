import { ORPCError } from '@orpc/server';
import { and, count, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { posts } from '#/db/schema/posts.ts';
import { websites } from '#/db/schema/websites.ts';
import { reads } from '#/orpc.ts';
import { canOpen, seesAllAuthors } from '../access.ts';
import { categoryScopes, visiblePosts } from '../category-access/scope.ts';
import { Id, Paging } from '../inputs.ts';
import { notTrashed, Post } from './query.ts';

const CustomerPost = Post.pick({
  id: true,
  websiteId: true,
  title: true,
  status: true,
  publishedAt: true,
  createdAt: true,
}).extend({ websiteName: z.string() });

/**
 * A customer's posts on every website the member may open, newest first: the
 * section on core's customer panel. They are someone else's posts, so the
 * member needs `all_authors`.
 */
const ofCustomer = reads(PERMISSIONS.view)
  .route({
    summary:
      'Lists the posts a customer wrote on every website the member may open, newest first; needs `all_authors`',
  })
  .input(Paging.extend({ customerId: Id }))
  .output(z.object({ posts: z.array(CustomerPost), totalCount: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    if (!seesAllAuthors(member)) {
      throw new ORPCError('FORBIDDEN', { message: 'You can only work on your own posts' });
    }

    const where = and(
      eq(posts.authorKind, 'customer'),
      eq(posts.authorId, input.customerId),
      notTrashed,
      canOpen(member),
      visiblePosts(member, await categoryScopes(tx, member)),
    );

    const [rows, [total]] = await Promise.all([
      tx
        .select({
          id: posts.id,
          websiteId: posts.websiteId,
          websiteName: websites.name,
          title: posts.title,
          status: posts.status,
          publishedAt: posts.publishedAt,
          createdAt: posts.createdAt,
        })
        .from(posts)
        .innerJoin(websites, eq(websites.id, posts.websiteId))
        .where(where)
        .orderBy(desc(posts.createdAt), desc(posts.id))
        .limit(input.perPage)
        .offset((input.page - 1) * input.perPage),
      tx
        .select({ value: count() })
        .from(posts)
        .innerJoin(websites, eq(websites.id, posts.websiteId))
        .where(where),
    ]);

    return { posts: rows, totalCount: total?.value ?? 0 };
  });

export const customerPostProcedures = { ofCustomer };
