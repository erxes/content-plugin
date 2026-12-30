import { createServer, type Server } from 'node:http';
import type * as Sdk from '@erxes/plugin-sdk';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import type * as CoreModule from '#/core.ts';
import { createApp } from '#/server.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

/** The storage link core gives for each file. */
const LINKS = vi.hoisted((): Record<string, string> => ({
  cloudPhoto: 'https://imagedelivery.net/account/cloudPhoto-photo.png/public',
  bucketPhoto: 'https://bucket.example.com/public',
}));

vi.mock('#/core.ts', async (importOriginal) => {
  const { portalsStandIn } = await import('#/test/portals.ts');

  return {
    ...(await importOriginal<typeof CoreModule>()),
    core: {
      forOrg: () => ({
        portals: portalsStandIn,
        files: { get: async ({ id }: { id: string }) => ({ id, downloadUrl: LINKS[id] }) },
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

const image = (id: string) => ({
  url: `/core/v1/files/${id}/download`,
  name: `${id}.png`,
  type: 'image/png',
});

describe('image widths', () => {
  it('sends an image at the width a website asks for, where Cloudflare keeps it', async () => {
    const orgId = newOrg();
    const admin = clientAs(orgId);
    const site = await admin.websites.create({ name: 'Shop', languages: ['en'] });

    await admin.posts.create({
      websiteId: site.id,
      title: 'Workshop',
      status: 'published',
      images: [image('cloudPhoto'), image('bucketPhoto')],
    });

    const linkOf = async (path: string) =>
      (await fetch(`${base}/public/files/${orgId}/${path}`, { redirect: 'manual' })).headers.get(
        'location',
      );

    const photo = 'https://imagedelivery.net/account/cloudPhoto-photo.png';

    await expect(linkOf('cloudPhoto')).resolves.toBe(`${photo}/public`);
    await expect(linkOf('cloudPhoto?w=800')).resolves.toBe(`${photo}/w=800`);
    await expect(linkOf('cloudPhoto?w=99999')).resolves.toBe(`${photo}/public`);
    await expect(linkOf('cloudPhoto?w=wide')).resolves.toBe(`${photo}/public`);
    await expect(linkOf('bucketPhoto?w=800')).resolves.toBe(LINKS.bucketPhoto);
  });
});
