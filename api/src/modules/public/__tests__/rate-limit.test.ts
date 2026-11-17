import type { Server } from 'node:http';
import { count, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { withOrg } from '#/db/client.ts';
import { rateLimits } from '#/db/schema/rate-limits.ts';
import { sweepRateLimits } from '#/modules/public/rate-limit.ts';
import { createApp } from '#/server.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

// Two apps on one database, as two replicas of the API.
const replicas: string[] = [];
const servers: Server[] = [];

beforeAll(async () => {
  for (let n = 0; n < 2; n += 1) {
    const server = createApp().listen(0, '127.0.0.1');

    await new Promise<void>((resolve) => {
      server.once('listening', () => resolve());
    });

    const address = server.address();

    if (!address || typeof address === 'string') throw new Error('not listening on a port');

    servers.push(server);
    replicas.push(`http://127.0.0.1:${address.port}`);
  }
});

afterAll(() => {
  for (const server of servers) server.close();
});

const CHANGES_PER_MINUTE = 120;

/** A change from `client`, as the proxy in front of the API reports it, on replica `n`. */
const change = (key: string, client: string, n = 0) =>
  fetch(`${replicas[n % 2]}/public/v1/menus/missing`, {
    method: 'DELETE',
    headers: { 'x-api-key': key, 'x-forwarded-for': client },
  });

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId);
  const site = await admin.websites.create({ name: 'News' });
  const { key } = await admin.websiteKeys.replace({ websiteId: site.id, access: 'write' });

  return { orgId, admin, key };
};

const rowsOf = async (orgId: string) => {
  const [row] = await withOrg(orgId, (tx) => tx.select({ total: count() }).from(rateLimits));

  return row?.total;
};

describe('website API limits', () => {
  it('count each client across replicas, and stop only the one past its limit', async () => {
    const { admin, key } = await setup();
    const other = await admin.websites.create({ name: 'Shop' });

    const otherKey = (await admin.websiteKeys.replace({ websiteId: other.id, access: 'write' }))
      .key;

    // All at once, half on each replica: the shared count lets exactly the limit through.
    const statuses = await Promise.all(
      Array.from({ length: CHANGES_PER_MINUTE }, (_, n) =>
        change(key, '203.0.113.1', n).then((response) => response.status),
      ),
    );

    expect(statuses).toEqual(Array.from({ length: CHANGES_PER_MINUTE }, () => 404));

    const stopped = await change(key, '203.0.113.1');

    expect(stopped.status).toBe(429);
    expect(stopped.headers.get('retry-after')).toMatch(/^\d+$/u);
    await expect(stopped.json()).resolves.toMatchObject({ code: 'RATE_LIMITED' });
    // Another visitor, and the same visitor on another website, carry on.
    expect((await change(key, '203.0.113.2')).status).toBe(404);
    expect((await change(otherKey, '203.0.113.1')).status).toBe(404);
  });

  it('start again when the minute is over, and the hourly job clears what is left', async () => {
    const { orgId, key } = await setup();

    await Promise.all(
      Array.from({ length: CHANGES_PER_MINUTE }, (_, n) => change(key, '198.51.100.7', n)),
    );

    expect((await change(key, '198.51.100.7')).status).toBe(429);

    await withOrg(orgId, (tx) =>
      tx.update(rateLimits).set({ resetAt: sql`now() - interval '1 second'` }),
    );

    expect((await change(key, '198.51.100.7')).status).toBe(404);

    await withOrg(orgId, (tx) =>
      tx.update(rateLimits).set({ resetAt: sql`now() - interval '1 second'` }),
    );
    await sweepRateLimits(orgId);

    await expect(rowsOf(orgId)).resolves.toBe(0);
  });
});

describe('file limits', () => {
  it('count in an organisation with a website, and leave no row for a made-up one', async () => {
    const { orgId } = await setup();
    const madeUp = newOrg();

    for (const org of [orgId, madeUp]) {
      expect((await fetch(`${replicas[0]}/public/files/${org}/file-1`)).status).toBe(404);
    }

    await expect(rowsOf(orgId)).resolves.toBe(1);
    await expect(rowsOf(madeUp)).resolves.toBe(0);
  });
});
