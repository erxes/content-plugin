import { createServer, type Server } from 'node:http';
import type * as Sdk from '@erxes/plugin-sdk';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import { PERMISSIONS as P } from '#/core.ts';
import type * as CoreModule from '#/core.ts';
import { signPreview } from '#/modules/previews/token.ts';
import { createApp } from '#/server.ts';
import { clientAs, newOrg, portalTokenOf } from '#/test/clients.ts';

const storage = vi.hoisted(() => ({ url: '' }));

vi.mock('#/core.ts', async (importOriginal) => {
  const { portalsStandIn } = await import('#/test/portals.ts');

  return {
    ...(await importOriginal<typeof CoreModule>()),
    core: {
      forOrg: () => ({
        portals: portalsStandIn,
        files: {
          get: async ({ id }: { id: string }) => ({ id, downloadUrl: `${storage.url}/${id}` }),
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
let bucket: Server;

const listen = async (server: Server) => {
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const address = server.address();

  if (!address || typeof address === 'string') throw new Error('not listening on a port');

  return `http://127.0.0.1:${address.port}`;
};

beforeAll(async () => {
  bucket = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'image/webp' }).end('bytes');
  });
  storage.url = await listen(bucket);
  app = createServer(createApp());
  base = await listen(app);
});

afterAll(() => {
  app.close();
  bucket.close();
});

const coreFile = (id: string) => ({
  url: `/core/v1/files/${id}/download`,
  name: `${id}.webp`,
  type: 'image/webp',
});

const Previewed = z.object({
  title: z.string(),
  status: z.string(),
  content: z.string(),
  thumbnail: z.object({ publicUrl: z.string() }),
});

/** A website with a preview page and a draft with a thumbnail and an image in its body. */
const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin' });
  const site = await admin.websites.create({ name: 'News' });

  await admin.websites.update({ id: site.id, previewUrl: 'news.test/api/preview' });

  const draft = await admin.posts.create({
    websiteId: site.id,
    title: 'Road works',
    thumbnail: coreFile('thumb'),
    content: '<p>Map</p><img src="/core/v1/files/map/download">',
  });

  const portal = await portalTokenOf(orgId, site.id);

  /** What the website's server gets for a preview token. */
  const previewOf = (token: string) =>
    fetch(`${base}/portal/v1/preview?token=${encodeURIComponent(token)}`, {
      headers: { 'x-portal-token': portal },
    });

  /** The preview token in the link a member gets. */
  const linkOf = async () => {
    const { url } = await admin.previews.get({ id: draft.id });

    return new URL(url ?? '');
  };

  return { orgId, admin, site, draft, previewOf, linkOf };
};

/** Where a file address sends a browser: its status. */
const statusOf = async (url: string) => {
  const address = new URL(url);

  return (await fetch(`${base}${address.pathname}${address.search}`, { redirect: 'manual' }))
    .status;
};

describe('post previews', () => {
  it("open a draft on the website's preview page, with its files", async () => {
    const { draft, linkOf, previewOf } = await setup();
    const link = await linkOf();

    expect(link.origin + link.pathname).toBe('https://news.test/api/preview');
    expect(link.searchParams.get('path')).toBe(`/posts/${draft.id}`);
    expect(link.searchParams.get('language')).toBe('en');

    const response = await previewOf(link.searchParams.get('token') ?? '');
    const post = Previewed.parse(await response.json());

    expect(post).toMatchObject({ title: 'Road works', status: 'draft' });
    expect(post.thumbnail.publicUrl).toContain('/thumb?preview=');
    expect(post.content).toContain('/map?preview=');
    expect(await statusOf(post.thumbnail.publicUrl)).toBe(302);

    // Without the token a draft's file stays private.
    expect(await statusOf(post.thumbnail.publicUrl.split('?')[0] ?? '')).toBe(404);
  });

  it('opens only the previewed post, its own website and its own files, until it expires', async () => {
    const { orgId, site, draft, linkOf, previewOf } = await setup();
    const token = (await linkOf()).searchParams.get('token') ?? '';
    const other = await setup();

    expect((await other.previewOf(token)).status).toBe(404);

    const files = `${base}/public/files/${orgId}`;

    expect(await statusOf(`${files}/elsewhere?preview=${encodeURIComponent(token)}`)).toBe(404);

    const expired = signPreview(
      { orgId, websiteId: site.id, postId: draft.id, language: 'en' },
      Date.now() - 16 * 60 * 1000,
    );

    expect((await previewOf(expired)).status).toBe(404);
    expect((await previewOf(`${token}x`)).status).toBe(404);
  });

  it('gives no link without a preview page, and none for a post the member cannot open', async () => {
    const { orgId, admin, site, draft } = await setup();

    await admin.websites.update({ id: site.id, previewUrl: '' });
    expect(await admin.previews.get({ id: draft.id })).toMatchObject({ url: null });

    const writer = clientAs(orgId, { userId: 'writer', permissions: [P.view, P.submit, P.edit] });

    await expect(writer.previews.get({ id: draft.id })).rejects.toThrow(
      'You can only work on your own posts',
    );
  });
});
