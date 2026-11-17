import { sql } from 'drizzle-orm';
import type { Request } from 'express';
import {
  type ClientRateLimitInfo,
  ipKeyGenerator,
  rateLimit,
  type Store,
} from 'express-rate-limit';
import { z } from 'zod';
import { withOrg } from '#/db/client.ts';
import { rateLimits } from '#/db/schema/rate-limits.ts';
import { websites } from '#/db/schema/websites.ts';

const WINDOW_MS = 60_000;

/** The organisation a count belongs to, and the limit and client within it. */
const ClientKey = z.tuple([z.string(), z.string()]);

const Counted = z.object({ hits: z.coerce.number(), reset_at: z.coerce.date() });

const parse = (key: string) => ClientKey.parse(JSON.parse(key));

/**
 * Counts in `content_rate_limits`, so every replica of the API shares them. A count lives under
 * its organisation's row-level security, and only in one that has a website: a made-up
 * organisation in a file address leaves no row.
 */
class PostgresStore implements Store {
  localKeys = false;
  readonly prefix: string;

  constructor(prefix: string) {
    this.prefix = prefix;
  }

  async increment(key: string): Promise<ClientRateLimitInfo> {
    const [orgId, client] = parse(key);
    const name = `${this.prefix}:${client}`;
    const window = `${WINDOW_MS} milliseconds`;

    const { rows } = await withOrg(orgId, (tx) =>
      tx.execute(sql`
        insert into ${rateLimits} (id, org_id, key, hits, reset_at)
        select gen_random_uuid()::text, ${orgId}, ${name}, 1, now() + ${window}::interval
        where exists (select 1 from ${websites})
        on conflict (org_id, key) do update set
          hits = case when ${rateLimits.resetAt} <= now() then 1 else ${rateLimits.hits} + 1 end,
          reset_at = case when ${rateLimits.resetAt} <= now()
            then now() + ${window}::interval else ${rateLimits.resetAt} end
        returning hits, reset_at`),
    );

    const [counted] = z.array(Counted).parse(rows);

    return counted
      ? { totalHits: counted.hits, resetTime: counted.reset_at }
      : { totalHits: 0, resetTime: undefined };
  }

  async decrement(key: string) {
    const [orgId, client] = parse(key);

    await withOrg(orgId, (tx) =>
      tx.execute(sql`update ${rateLimits} set hits = greatest(${rateLimits.hits} - 1, 0)
        where ${rateLimits.key} = ${`${this.prefix}:${client}`}`),
    );
  }

  async resetKey(key: string) {
    const [orgId, client] = parse(key);

    await withOrg(orgId, (tx) =>
      tx.execute(
        sql`delete from ${rateLimits} where ${rateLimits.key} = ${`${this.prefix}:${client}`}`,
      ),
    );
  }
}

/** The client's address; IPv6 by its /56, which one home or office holds. */
export const clientOf = (req: Request) => ipKeyGenerator(req.ip ?? '');

/**
 * At most `perMinute` requests a minute from each client, counted across replicas. `keyOf`
 * names the organisation and the client within it, or null to let the request through.
 */
export const limitPerClient = (
  name: string,
  perMinute: number,
  keyOf: (req: Request) => { orgId: string; client: string } | null,
) =>
  rateLimit({
    windowMs: WINDOW_MS,
    limit: perMinute,
    standardHeaders: true,
    legacyHeaders: false,
    store: new PostgresStore(name),
    keyGenerator: (req) => {
      const key = keyOf(req);

      return key ? JSON.stringify([key.orgId, key.client]) : '';
    },
    skip: (req) => keyOf(req) === null,
    message: {
      code: 'RATE_LIMITED',
      status: 429,
      message: 'Too many requests, try again in a minute',
    },
  });

/** Counts whose minute is over, which the hourly job clears. */
export const sweepRateLimits = (orgId: string) =>
  withOrg(orgId, (tx) =>
    tx.execute(sql`delete from ${rateLimits} where ${rateLimits.resetAt} <= now()`),
  );
