import { index, jsonb, text, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { id, orgId, websiteId } from '../columns.ts';
import { POST_EVENT_KINDS } from '../enums.ts';
import { table } from '../table.ts';
import { websiteRef } from './website-ref.ts';

/**
 * What happened to a post and who did it (`userId`; null for core's jobs), for the reports'
 * audit log and a writer's history. It names the post by id and keeps its title as it was, so
 * it outlives a post deleted forever. `details` holds the facts of the kind: a status's `from`,
 * a slug's `from` and `to`, an editor's `note`.
 */
export const postEvents = table(
  'post_events',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    postId: text().notNull(),
    postTitle: text().notNull(),
    kind: text({ enum: POST_EVENT_KINDS }).notNull(),
    userId: text(),
    /** `clock_timestamp()`: events written in one transaction keep their order. */
    at: timestamp({ withTimezone: true })
      .notNull()
      .default(sql`clock_timestamp()`),
    details: jsonb().$type<Record<string, string>>().notNull().default({}),
  },
  (t) => [
    websiteRef('content_post_events_website_fkey', t),
    index('content_post_events_website_at_idx').on(t.orgId, t.websiteId, t.at.desc()),
    index('content_post_events_post_at_idx').on(t.orgId, t.postId, t.at.desc()),
  ],
);
