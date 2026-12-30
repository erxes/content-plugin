import type { DeliveredEvent } from '@erxes/plugin-sdk';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { withOrg } from '#/db/client.ts';
import { comments } from '#/db/schema/comments.ts';
import { posts } from '#/db/schema/posts.ts';
import { subscriptions } from '#/db/schema/subscriptions.ts';

const Merged = z.object({ mergedIds: z.array(z.string()).min(1) });

/**
 * Core merged or deleted a customer (`CUSTOMER_EVENTS`). A merge moves the merged customers'
 * posts, comments and follows to the one kept, a follow both had kept once; a deletion ends their
 * follows and keeps their posts and comments without the customer's id or name. Returns how many
 * rows changed; other events change none.
 */
export const applyCustomerEvent = (event: DeliveredEvent) => {
  const { subjectType, subjectId, payload } = event.data;

  if (subjectType !== 'customer' || !subjectId) return Promise.resolve(0);

  return withOrg(event.organizationId, async (tx) => {
    if (event.type === 'core.customer.deleted') {
      const ended = await tx
        .delete(subscriptions)
        .where(eq(subscriptions.customerId, subjectId))
        .returning({ id: subscriptions.id });

      // The posts stay, written by a customer no longer named, so none links to a missing one.
      const kept = await tx
        .update(posts)
        .set({ authorId: null })
        .where(and(eq(posts.authorKind, 'customer'), eq(posts.authorId, subjectId)))
        .returning({ id: posts.id });

      const unnamed = await tx
        .update(comments)
        .set({ authorId: null, authorName: '', authorEmail: '' })
        .where(and(eq(comments.authorKind, 'customer'), eq(comments.authorId, subjectId)))
        .returning({ id: comments.id });

      return ended.length + kept.length + unnamed.length;
    }

    if (event.type !== 'core.customer.merged') return 0;

    const { mergedIds } = Merged.parse(payload);

    const moved = await tx
      .update(posts)
      .set({ authorId: subjectId })
      .where(and(eq(posts.authorKind, 'customer'), inArray(posts.authorId, mergedIds)))
      .returning({ id: posts.id });

    const spoken = await tx
      .update(comments)
      .set({ authorId: subjectId })
      .where(and(eq(comments.authorKind, 'customer'), inArray(comments.authorId, mergedIds)))
      .returning({ id: comments.id });

    const copied = await tx.execute(sql`
      insert into ${subscriptions} (id, org_id, website_id, customer_id, category_id, email)
      select gen_random_uuid()::text, org_id, website_id, ${subjectId}, category_id, bool_or(email)
      from ${subscriptions}
      where ${inArray(subscriptions.customerId, mergedIds)}
      group by org_id, website_id, category_id
      on conflict on constraint content_subscriptions_key
        do update set email = ${subscriptions}.email or excluded.email
    `);

    await tx.delete(subscriptions).where(inArray(subscriptions.customerId, mergedIds));

    return moved.length + spoken.length + (copied.rowCount ?? 0);
  });
};
