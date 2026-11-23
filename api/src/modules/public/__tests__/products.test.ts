import { createServer, type Server } from 'node:http';
import type * as Sdk from '@erxes/plugin-sdk';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import type * as CoreModule from '#/core.ts';
import { createApp } from '#/server.ts';
import { clientAs, newOrg, portalTokenOf } from '#/test/clients.ts';

const catalog = vi.hoisted(() => ({ refuse: false }));

const product = (id: string, status: 'active' | 'archived' = 'active') => ({
  id,
  kind: 'goods',
  status,
  name: `Product ${id}`,
  code: null,
  description: null,
  unit: 'pcs',
  price: 150_000,
  currency: 'MNT',
  imageIds: [],
});

vi.mock('#/core.ts', async (importOriginal) => {
  const { portalsStandIn } = await import('#/test/portals.ts');

  return {
    ...(await importOriginal<typeof CoreModule>()),
    core: {
      forOrg: () => ({
        portals: portalsStandIn,
        products: {
          lookup: async ({ ids }: { ids: string }) => {
            if (catalog.refuse)
              throw Object.assign(new Error('no scope'), { code: 'SCOPE_REQUIRED' });

            return {
              data: ids.split(',').map((id) => product(id, id === 'old' ? 'archived' : 'active')),
            };
          },
        },
      }),
    },
  };
});

vi.mock('@erxes/plugin-sdk', async (importOriginal) =>
  (await import('#/test/portals.ts')).sdkStandIn(await importOriginal<typeof Sdk>()),
);

let base = '';
let app: Server;

beforeAll(async () => {
  app = createServer(createApp());
  await new Promise<void>((resolve) => {
    app.listen(0, '127.0.0.1', () => resolve());
  });

  const address = app.address();

  if (!address || typeof address === 'string') throw new Error('not listening on a port');

  base = `http://127.0.0.1:${address.port}`;
});

afterAll(() => {
  app.close();
});

const products = (token: string, ids: string) =>
  fetch(`${base}/portal/v1/products?ids=${ids}`, { headers: { 'x-portal-token': token } });

/** A website with a published post naming `live` and `old`, and a draft naming `hidden`. */
const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId);
  const site = await admin.websites.create({ name: 'Shop' });
  const token = await portalTokenOf(orgId, site.id);

  await admin.posts.create({
    websiteId: site.id,
    title: 'Gift guide',
    status: 'published',
    customFieldsData: [{ field: 'picks', value: ['live', 'old'] }],
  });

  await admin.posts.create({
    websiteId: site.id,
    title: 'Next season',
    status: 'draft',
    customFieldsData: [{ field: 'picks', value: ['hidden'] }],
  });

  return { token };
};

describe('website products', () => {
  it("gives the active products published content names, and none a draft's", async () => {
    const { token } = await setup();

    catalog.refuse = false;

    const response = await products(token, 'hidden,live,old,unknown');

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual([
      {
        id: 'live',
        kind: 'goods',
        name: 'Product live',
        code: null,
        description: null,
        unit: 'pcs',
        price: 150_000,
        currency: 'MNT',
      },
    ]);
  });

  it("says so while the owner hasn't approved reading products", async () => {
    const { token } = await setup();

    catalog.refuse = true;

    const response = await products(token, 'live');

    expect(response.status).toBe(503);
    expect(z.object({ message: z.string() }).parse(await response.json()).message).toContain(
      'has not approved',
    );
  });
});
