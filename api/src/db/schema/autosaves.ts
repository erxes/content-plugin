import { index, jsonb, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { orgId, websiteId } from '../columns.ts';
import { LOCKABLE } from '../enums.ts';
import { table } from '../table.ts';
import { websiteRef } from './website-ref.ts';

/**
 * What a member typed into a post's or page's editor and has not saved, kept as they type so a
 * closed browser loses nothing. It is theirs alone and changes nothing on the website; saving or
 * discarding deletes it.
 */
export const autosaves = table(
  'autosaves',
  {
    orgId: orgId(),
    websiteId: websiteId(),
    userId: text().notNull(),
    objectType: text({ enum: LOCKABLE }).notNull(),
    /** The post or page; for one not saved yet, a key the editor made up. */
    key: text().notNull(),
    language: text().notNull(),
    /** The post or page; null for one not saved yet. */
    objectId: text(),
    /** The editor's form, which only the editor reads. */
    data: jsonb().$type<Record<string, unknown>>().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [
    primaryKey({
      name: 'content_autosaves_pkey',
      columns: [t.orgId, t.userId, t.objectType, t.key, t.language],
    }),
    websiteRef('content_autosaves_website_fkey', t),
    index('content_autosaves_updated_idx').on(t.orgId, t.updatedAt),
  ],
);
