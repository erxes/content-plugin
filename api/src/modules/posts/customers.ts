import { cursorPageOf } from '@erxes/core-contract';
import { ORPCError } from '@orpc/server';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { posts } from '#/db/schema/posts.ts';
import { websites } from '#/db/schema/websites.ts';
import { reads } from '#/orpc.ts';
import { canOpen, seesAllAuthors } from '../access.ts';
import { Id } from '../inputs.ts';
import { CursorQuery, keysetPage } from '../keyset.ts';
import { Post } from './query.ts';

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
  .input(CursorQuery.extend({ customerId: Id }))
  .output(cursorPageOf(CustomerPost))
  .handler(async ({ input, context: { tx, member } }) => {
    if (!seesAllAuthors(member)) {
      throw new ORPCError('FORBIDDEN', { message: 'You can only work on your own posts' });
    }

    const theirWebsites = tx.select({ id: websites.id }).from(websites).where(canOpen(member));

    return keysetPage(
      tx,
      {
        table: posts,
        id: posts.id,
        sort: posts.createdAt,
        descending: true,
        scope: and(
          eq(posts.authorKind, 'customer'),
          eq(posts.authorId, input.customerId),
          inArray(posts.websiteId, theirWebsites),
        ),
      },
      undefined,
      input,
      (where, orderBy, limit) =>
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
          .orderBy(...orderBy)
          .limit(limit),
    );
  });

export const customerPostProcedures = { ofCustomer };
