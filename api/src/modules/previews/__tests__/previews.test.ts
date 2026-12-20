import { createServer, type Server } from 'node:http';
import type * as Sdk from '@erxes/plugin-sdk';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import { PERMISSIONS as P } from '#/core.ts';
import type * as CoreModule from '#/core.ts';
import { signEditor, signPreview } from '#/modules/previews/token.ts';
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

  /** What the website's server learns from an editor token. */
  const editorOf = (token: string) =>
    fetch(`${base}/portal/v1/editor?token=${encodeURIComponent(token)}`, {
      headers: { 'x-portal-token': portal },
    });

  return { orgId, admin, site, draft, previewOf, linkOf, editorOf };
};

const Editor = z.object({
  websiteId: z.string(),
  memberId: z.string(),
  editsAll: z.boolean(),
  expiresAt: z.string(),
});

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

describe('Edit links on the website', () => {
  it('tell the site who opened it from erxes, for 30 days, and whether they edit every post', async () => {
    const { orgId, admin, site, draft, linkOf, editorOf } = await setup();
    const token = (await linkOf()).searchParams.get('editor') ?? '';
    const response = await editorOf(token);

    expect(response.status).toBe(200);

    const editor = Editor.parse(await response.json());

    expect(editor).toMatchObject({ websiteId: site.id, memberId: 'admin', editsAll: true });
    expect(new Date(editor.expiresAt).getTime() - Date.now()).toBeGreaterThan(29 * 86_400_000);

    // A writer edits only their own posts, so the site shows Edit only on those.
    const writer = clientAs(orgId, {
      userId: 'writer',
      permissions: [P.view, P.submit, P.edit, P.allLanguages],
    });

    const own = await writer.posts.create({ websiteId: site.id, title: 'Mine' });
    const writerLink = new URL((await writer.previews.get({ id: own.id })).url ?? '');

    expect(
      Editor.parse(await (await editorOf(writerLink.searchParams.get('editor') ?? '')).json()),
    ).toMatchObject({ memberId: 'writer', editsAll: false });

    // Open on the website goes through the preview page only for a published post.
    expect(await admin.previews.open({ id: draft.id })).toEqual({ url: null });
    await admin.posts.update({ id: draft.id, status: 'published' });

    const opened = new URL((await admin.previews.open({ id: draft.id })).url ?? '');

    expect(opened.origin + opened.pathname).toBe('https://news.test/api/preview');
    expect(opened.searchParams.get('path')).toBe(`/posts/${draft.id}`);
    expect(opened.searchParams.has('token')).toBe(false);
    expect((await editorOf(opened.searchParams.get('editor') ?? '')).status).toBe(200);
  });

  it("answer only this website's own, unexpired editor tokens", async () => {
    const { orgId, site, linkOf, editorOf } = await setup();
    const link = await linkOf();
    const other = await setup();

    expect((await other.editorOf(link.searchParams.get('editor') ?? '')).status).toBe(404);
    // A preview token is no editor token.
    expect((await editorOf(link.searchParams.get('token') ?? '')).status).toBe(404);

    const expired = signEditor(
      { orgId, websiteId: site.id, memberId: 'admin', editsAll: true },
      Date.now() - 31 * 86_400_000,
    );

    expect((await editorOf(expired)).status).toBe(404);
  });
});
