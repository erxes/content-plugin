import { PERMISSIONS_EXTENSION, READS_EXTENSION } from '@erxes/core-contract';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { createApp } from '#/server.ts';
import { ALL_PERMISSIONS, clientAs, newOrg } from '#/test/clients.ts';
import { fakeCoreSessions } from '#/test/session.ts';

const Operation = z.object({
  operationId: z.string(),
  summary: z.string().optional(),
  [READS_EXTENSION]: z.literal(true).optional(),
  [PERMISSIONS_EXTENSION]: z.array(z.string()).optional(),
});

const MemberDoc = z.object({
  paths: z.record(
    z.string(),
    z.object({
      get: Operation.optional(),
      post: Operation.optional(),
      put: Operation.optional(),
      patch: Operation.optional(),
      delete: Operation.optional(),
    }),
  ),
});

let base = '';
let server: ReturnType<ReturnType<typeof createApp>['listen']>;
let tokens: Awaited<ReturnType<typeof fakeCoreSessions>>;

beforeAll(async () => {
  tokens = await fakeCoreSessions();

  await new Promise<void>((resolve) => {
    server = createApp().listen(0, '127.0.0.1', () => resolve());
  });

  const address = server.address();

  if (!address || typeof address === 'string') throw new Error('not listening on a port');

  base = `http://127.0.0.1:${address.port}`;
});

afterAll(() => {
  server.close();
});

const operations = async () => {
  const doc = MemberDoc.parse(await (await fetch(`${base}/api/openapi/member.json`)).json());

  return Object.values(doc.paths).flatMap((item) =>
    [item.get, item.post, item.put, item.patch, item.delete].filter((op) => !!op),
  );
};

const operation = async (id: string) => (await operations()).find((op) => op.operationId === id);

describe('the assistant calls the member routes', () => {
  it("reads a website's overview for a date range sent as JSON", async () => {
    const orgId = newOrg();
    const site = await clientAs(orgId, { userId: 'ann' }).websites.create({ name: 'Blog' });
    const token = await tokens.session(orgId, 'ann', ALL_PERMISSIONS);

    const response = await fetch(`${base}/api/v1/overview/get`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        websiteId: site.id,
        from: '2026-10-01T00:00:00+08:00',
        to: '2026-11-01T00:00:00+08:00',
      }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ published: { current: 0 }, mostViewed: [] });
  });

  it('runs an overview as a read and a new website as a write, each with its permission', async () => {
    expect(await operation('overview.get')).toMatchObject({
      [READS_EXTENSION]: true,
      [PERMISSIONS_EXTENSION]: [PERMISSIONS.view],
    });

    const create = await operation('websites.create');

    expect(create?.[READS_EXTENSION]).toBeUndefined();
    expect(create?.[PERMISSIONS_EXTENSION]).toEqual([PERMISSIONS.manage]);
  });

  it('says what every route does', async () => {
    const unsaid = (await operations())
      .filter((op) => !op.summary?.trim())
      .map((op) => op.operationId);

    expect(unsaid).toEqual([]);
  });
});
