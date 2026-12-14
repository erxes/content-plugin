import { ORPCError } from '@orpc/server';
import { and, countDistinct, eq, inArray, isNull, notInArray, or } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { categories } from '#/db/schema/posts.ts';
import { subscriptions } from '#/db/schema/subscriptions.ts';
import { reads } from '#/orpc.ts';
import { openWebsite } from '../access.ts';
import { Id, Ids } from '../inputs.ts';
import { siteReads } from '../public/site.ts';
import { live, isTrashed } from '../trash/live.ts';

/** The subscriptions a post on the website in these categories reaches. */
export const followsPost = (websiteId: string, categoryIds: string[]) =>
  and(
    eq(subscriptions.websiteId, websiteId),
    or(
      isNull(subscriptions.categoryId),
      categoryIds.length ? inArray(subscriptions.categoryId, categoryIds) : undefined,
    ),
  );

/** What a customer follows: the whole website (`categoryId` null) or a category. */
const Subscription = z.object({ categoryId: z.string().nullable(), email: z.boolean() });

const Target = z.object({
  /** A category of the website; leave it out to follow the whole website. */
  categoryId: Id.nullable().default(null),
});

/** A website procedure for the signed-in customer; their token goes with the portal's. */
const customerReads = siteReads.use(({ context: { customer }, next }) => {
  if (!customer) throw new ORPCError('UNAUTHORIZED', { message: 'Sign in to follow' });

  return next({ context: { customerId: customer.customerId } });
});

const whose = (websiteId: string, customerId: string) =>
  and(eq(subscriptions.websiteId, websiteId), eq(subscriptions.customerId, customerId));

/** A follow of a category in the Trash waits there with it. */
const mine = (tx: Tx, websiteId: string, customerId: string) =>
  tx
    .select({ categoryId: subscriptions.categoryId, email: subscriptions.email })
    .from(subscriptions)
    .where(
      and(
        whose(websiteId, customerId),
        or(
          isNull(subscriptions.categoryId),
          notInArray(
            subscriptions.categoryId,
            tx.select({ id: categories.id }).from(categories).where(isTrashed(categories)),
          ),
        ),
      ),
    )
    .orderBy(subscriptions.createdAt);

const list = customerReads
  .route({
    method: 'GET',
    path: '/subscriptions',
    summary: 'What the signed-in customer follows on this website (customer token)',
  })
  .output(z.array(Subscription))
  .handler(({ context: { tx, website, customerId } }) => mine(tx, website.id, customerId));

/**
 * Follows the website or a category; `email` also sends new posts by email, besides the
 * inbox. Following again changes `email`.
 */
const follow = customerReads
  .route({
    method: 'PUT',
    path: '/subscriptions',
    summary: 'Follow the website or a category (customer token)',
  })
  .input(Target.extend({ email: z.boolean().default(false) }))
  .output(z.array(Subscription))
  .handler(async ({ input, context: { tx, website, customerId } }) => {
    if (input.categoryId) {
      const [category] = await tx
        .select({ id: categories.id })
        .from(categories)
        .where(
          and(
            eq(categories.id, input.categoryId),
            eq(categories.websiteId, website.id),
            live(categories),
          ),
        );

      if (!category) throw new ORPCError('NOT_FOUND', { message: 'No such category' });
    }

    await tx
      .insert(subscriptions)
      .values({ orgId: website.orgId, websiteId: website.id, customerId, ...input })
      .onConflictDoUpdate({
        target: [
          subscriptions.orgId,
          subscriptions.websiteId,
          subscriptions.customerId,
          subscriptions.categoryId,
        ],
        set: { email: input.email },
      });

    return mine(tx, website.id, customerId);
  });

/**
 * Takes `?categoryId=` in the query, since many mobile HTTP clients and proxies drop a DELETE's
 * body; a body, as browsers send it, still works.
 */
const unfollow = customerReads
  .route({
    method: 'DELETE',
    path: '/subscriptions',
    inputStructure: 'detailed',
    summary: 'Stop following the website or a category (customer token)',
  })
  .input(
    z
      .object({ query: Target, body: Target.optional() })
      .transform(({ query, body }) => body ?? query),
  )
  .output(z.array(Subscription))
  .handler(async ({ input, context: { tx, website, customerId } }) => {
    await tx
      .delete(subscriptions)
      .where(
        and(
          whose(website.id, customerId),
          input.categoryId
            ? eq(subscriptions.categoryId, input.categoryId)
            : isNull(subscriptions.categoryId),
        ),
      );

    return mine(tx, website.id, customerId);
  });

export const publicSubscriptions = { list, follow, unfollow };

/** How many customers a post in these categories would reach: for the post's publish panel. */
const reach = reads(PERMISSIONS.view)
  .route({
    summary:
      'Counts the customers a post in these categories would reach: those following the website or any of the categories',
  })
  .input(z.object({ websiteId: Id, categoryIds: Ids.default([]) }))
  .output(z.object({ customers: z.int() }))
  .handler(async ({ input, context: { tx, member } }) => {
    await openWebsite(tx, member, input.websiteId);

    const [row] = await tx
      .select({ customers: countDistinct(subscriptions.customerId) })
      .from(subscriptions)
      .where(followsPost(input.websiteId, input.categoryIds));

    return { customers: row?.customers ?? 0 };
  });

export const subscriptionProcedures = { reach };
