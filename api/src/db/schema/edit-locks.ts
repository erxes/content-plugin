import { primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { orgId, websiteId } from '../columns.ts';
import { LOCKABLE } from '../enums.ts';
import { table } from '../table.ts';
import { websiteRef } from './website-ref.ts';

/**
 * Who is editing a post or page now: one row per object, kept alive by the editor's heartbeat.
 * A row whose heartbeat is older than a minute (`modules/locks/editors.ts`) is free. Deleting
 * the object deletes its row, as with translations.
 */
export const editLocks = table(
  'edit_locks',
  {
    orgId: orgId(),
    websiteId: websiteId(),
    objectType: text({ enum: LOCKABLE }).notNull(),
    objectId: text().notNull(),
    userId: text().notNull(),
    heartbeatAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({
      name: 'content_edit_locks_pkey',
      columns: [t.orgId, t.objectType, t.objectId],
    }),
    websiteRef('content_edit_locks_website_fkey', t),
  ],
);
