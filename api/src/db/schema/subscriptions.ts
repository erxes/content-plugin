import { boolean, foreignKey, index, text, unique } from 'drizzle-orm/pg-core';
import { createdAt, id, orgId, websiteId } from '../columns.ts';
import { table } from '../table.ts';
import { categories } from './posts.ts';
import { websiteRef } from './website-ref.ts';

/**
 * A customer following a website (no category) or one of its categories. A post that goes live
 * reaches the customers who follow its website or one of its categories, once.
 */
export const subscriptions = table(
  'subscriptions',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    /** Core's customer. */
    customerId: text().notNull(),
    categoryId: text(),
    /** Also by email, besides the inbox. */
    email: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    websiteRef('content_subscriptions_website_fkey', t),
    foreignKey({
      name: 'content_subscriptions_category_fkey',
      columns: [t.categoryId],
      foreignColumns: [categories.id],
    }).onDelete('cascade'),
    unique('content_subscriptions_key')
      .on(t.orgId, t.websiteId, t.customerId, t.categoryId)
      .nullsNotDistinct(),
    index('content_subscriptions_customer_idx').on(t.orgId, t.customerId),
  ],
);
