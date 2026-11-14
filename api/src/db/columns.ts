import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { bigint, text, timestamp } from 'drizzle-orm/pg-core';

/** A text id; imported records keep theirs. */
export const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => randomUUID());

/** The core organisation. Row-level security shows a transaction only its own rows. */
export const orgId = () => text().notNull();

/** Money in the organisation's currency's smallest unit (₮1,500 → 150000), as core keeps it. */
export const money = () => bigint({ mode: 'number' });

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
