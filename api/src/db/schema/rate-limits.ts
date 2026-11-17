import { index, integer, text, timestamp, unique } from 'drizzle-orm/pg-core';
import { id, orgId } from '../columns.ts';
import { table } from '../table.ts';

/**
 * Requests a client made in the current minute, shared by every API replica
 * (`modules/public/rate-limit.ts`). The table is unlogged: a crash empties it,
 * which only resets the counts.
 */
export const rateLimits = table(
  'rate_limits',
  {
    id: id(),
    orgId: orgId(),
    /** The limit and the client: `site-reads:<website id>:<address>`. */
    key: text().notNull(),
    hits: integer().notNull(),
    resetAt: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [
    unique('content_rate_limits_key').on(t.orgId, t.key),
    index('content_rate_limits_reset_idx').on(t.orgId, t.resetAt),
  ],
);
