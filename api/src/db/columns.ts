import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { type ExtraConfigColumn, index, text, timestamp } from 'drizzle-orm/pg-core';

/** A text id; imported records keep theirs. */
export const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => randomUUID());

/** The core organisation. Row-level security shows a transaction only its own rows. */
export const orgId = () => text().notNull();

/** `clock_timestamp()`: rows written in one transaction keep their order. */
export const createdAt = () =>
  timestamp({ withTimezone: true })
    .notNull()
    .default(sql`clock_timestamp()`);

export const updatedAt = () =>
  timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const emptyTextArray = sql`'{}'::text[]`;

/** The website a row belongs to; `websiteRef` adds the foreign key that keeps it in the same organisation. */
export const websiteId = () => text().notNull();

/**
 * When a member moved the row to the Trash, which hides it everywhere but there, and who did;
 * null for a row in use. It keeps its slug, so restoring it clashes with nothing.
 */
export const trashColumns = () => ({
  deletedAt: timestamp({ withTimezone: true }),
  deletedBy: text(),
});

/** The Trash, newest first, and the rows in it long enough to delete for good. */
export const trashIndex = (
  name: string,
  t: { orgId: ExtraConfigColumn; websiteId: ExtraConfigColumn; deletedAt: ExtraConfigColumn },
) =>
  index(name)
    .on(t.orgId, t.websiteId, t.deletedAt.desc())
    .where(sql`${t.deletedAt} is not null`);
