import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import type * as CoreModule from '#/core.ts';
import { createApp } from '#/server.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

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

vi.mock('#/core.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof CoreModule>()),
  core: {
    forOrg: () => ({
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
}));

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

const products = (key: string, ids: string) =>
  fetch(`${base}/public/v1/products?ids=${ids}`, { headers: { 'x-api-key': key } });

/** A website with a published post naming `live` and `old`, and a draft naming `hidden`. */
const setup = async () => {
  const admin = clientAs(newOrg());
  const site = await admin.websites.create({ name: 'Shop' });
  const { key } = await admin.websiteKeys.replace({ websiteId: site.id, access: 'read' });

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

  return { key };
};

describe('website products', () => {
  it("gives the active products published content names, and none a draft's", async () => {
    const { key } = await setup();

    catalog.refuse = false;

    const response = await products(key, 'hidden,live,old,unknown');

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
    const { key } = await setup();

    catalog.refuse = true;

    const response = await products(key, 'live');

    expect(response.status).toBe(503);
    expect(z.object({ message: z.string() }).parse(await response.json()).message).toContain(
      'has not approved',
    );
  });
});
