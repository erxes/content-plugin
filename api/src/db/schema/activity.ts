import { sql } from 'drizzle-orm';
import { index, jsonb, text, timestamp } from 'drizzle-orm/pg-core';
import { id, orgId } from '../columns.ts';
import { ACTIVITY_ACTIONS, ACTIVITY_OBJECTS } from '../enums.ts';
import { table } from '../table.ts';
import { websiteRef } from './website-ref.ts';

/**
 * The activity log: what happened to everything on a website and who did it (`userId`; null for
 * core's jobs, customers and the website's server). It names the object by id and keeps its name
 * as it was, so it outlives an object deleted forever.
 */
export const activity = table(
  'activity',
  {
    id: id(),
    orgId: orgId(),
    /** Null for what every website shares: roles, who has them, and a deleted website. */
    websiteId: text(),
    objectType: text({ enum: ACTIVITY_OBJECTS }).notNull(),
    objectId: text().notNull(),
    objectName: text().notNull(),
    action: text({ enum: ACTIVITY_ACTIONS }).notNull(),
    /** The field a change is to, with its values unless they are long. */
    field: text(),
    before: jsonb().$type<unknown>(),
    after: jsonb().$type<unknown>(),
    userId: text(),
    /** `clock_timestamp()`: entries written in one transaction keep their order. */
    at: timestamp({ withTimezone: true })
      .notNull()
      .default(sql`clock_timestamp()`),
    /** The facts of the action: a status's `from`, a translation's `language`, an editor's `note`. */
    details: jsonb().$type<Record<string, string>>().notNull().default({}),
  },
  (t) => [
    websiteRef('content_activity_website_fkey', t),
    index('content_activity_website_at_idx').on(t.orgId, t.websiteId, t.at.desc()),
    index('content_activity_object_at_idx').on(t.orgId, t.objectId, t.at.desc()),
  ],
);
