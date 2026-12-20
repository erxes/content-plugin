import { createServer, type Server } from 'node:http';
import type * as Sdk from '@erxes/plugin-sdk';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import type * as CoreModule from '#/core.ts';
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
  bucket = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'image/png' }).end(`bytes of ${req.url}`);
  });
  storage.url = await listen(bucket);
  app = createServer(createApp());
  base = await listen(app);
});

afterAll(() => {
  app.close();
  bucket.close();
});

const coreFile = (id: string, name: string, type: string) => ({
  url: `/core/v1/files/${id}/download`,
  name,
  type,
  size: 2048,
});

/** A PDF as the editor saves it: the file, and an image of each page in order. */
const pdfOf = (id: string, pageCount: number) => ({
  pdf: coreFile(id, `${id}.pdf`, 'application/pdf'),
  pages: Array.from({ length: pageCount }, (_, at) =>
    coreFile(`${id}Page${at + 1}`, `${id}-page-${at + 1}.png`, 'image/png'),
  ),
});

const read = async (token: string, path: string) => {
  const response = await fetch(`${base}/portal/v1${path}`, {
    headers: { 'x-portal-token': token },
  });

  return z.unknown().parse(await response.json());
};

const PublicFile = z.object({ url: z.string(), publicUrl: z.string(), name: z.string() });

const WithPdf = z.object({
  pdfAttachment: z.object({ pdf: PublicFile, pages: z.array(PublicFile) }).nullable(),
});

const statusOf = async (publicUrl: string) =>
  (await fetch(`${base}${new URL(publicUrl).pathname}`)).status;

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId);
  const site = await admin.websites.create({ name: 'Library', languages: ['en'] });
  const token = await portalTokenOf(orgId, site.id);

  return { orgId, admin, site, token };
};

describe('PDF attachments', () => {
  it('adds, replaces and removes a PDF on a post and a page', async () => {
    const { admin, site } = await setup();

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Annual report',
      pdfAttachment: pdfOf('report', 2),
    });

    const page = await admin.pages.create({
      websiteId: site.id,
      name: 'Menu',
      pdfAttachment: pdfOf('menu', 1),
    });

    expect((await admin.posts.get({ id: post.id })).post.pdfAttachment).toEqual(pdfOf('report', 2));
    expect((await admin.pages.get({ id: page.id })).page.pdfAttachment).toEqual(pdfOf('menu', 1));

    await admin.posts.update({ id: post.id, pdfAttachment: pdfOf('report2', 3) });
    await admin.pages.update({ id: page.id, pdfAttachment: pdfOf('menu2', 2) });

    expect((await admin.posts.get({ id: post.id })).post.pdfAttachment).toEqual(
      pdfOf('report2', 3),
    );
    expect((await admin.pages.get({ id: page.id })).page.pdfAttachment).toEqual(pdfOf('menu2', 2));

    await admin.posts.update({ id: post.id, pdfAttachment: null });
    await admin.pages.update({ id: page.id, pdfAttachment: null });

    expect((await admin.posts.get({ id: post.id })).post.pdfAttachment).toBeNull();
    expect((await admin.pages.get({ id: page.id })).page.pdfAttachment).toBeNull();
  });

  it('refuses a PDF that is not one, has no page images or has too many pages', async () => {
    const { admin, site } = await setup();
    const post = await admin.posts.create({ websiteId: site.id, title: 'Report' });
    const report = pdfOf('report', 1);

    const refused = [
      { ...report, pdf: coreFile('sheet', 'sheet.xlsx', 'application/vnd.ms-excel') },
      { ...report, pages: [] },
      { ...report, pages: [coreFile('notes', 'notes.txt', 'text/plain')] },
      pdfOf('long', 101),
    ];

    for (const pdfAttachment of refused) {
      await expect(admin.posts.update({ id: post.id, pdfAttachment })).rejects.toMatchObject({
        code: 'BAD_REQUEST',
      });
    }

    expect((await admin.posts.get({ id: post.id })).post.pdfAttachment).toBeNull();
  });

  it('gives websites the pages in order at public addresses, once published', async () => {
    const { orgId, admin, site, token } = await setup();

    await admin.posts.create({
      websiteId: site.id,
      title: 'Annual report',
      status: 'published',
      pdfAttachment: pdfOf('report', 3),
    });
    await admin.pages.create({
      websiteId: site.id,
      name: 'Menu',
      status: 'published',
      pdfAttachment: pdfOf('menu', 1),
    });
    await admin.posts.create({
      websiteId: site.id,
      title: 'Draft',
      pdfAttachment: pdfOf('draft', 1),
    });

    const { posts } = z.object({ posts: z.array(WithPdf) }).parse(await read(token, '/posts'));
    const page = WithPdf.parse(await read(token, '/pages/menu'));
    const report = posts[0]?.pdfAttachment;
    const files = `/public/files/${orgId}`;

    expect(posts).toHaveLength(1);
    expect(report?.pdf.name).toBe('report.pdf');
    expect(report?.pages.map((each) => new URL(each.publicUrl).pathname)).toEqual([
      `${files}/reportPage1`,
      `${files}/reportPage2`,
      `${files}/reportPage3`,
    ]);
    expect(page.pdfAttachment?.pages.map((each) => each.name)).toEqual(['menu-page-1.png']);

    const shown = [
      report?.pdf.publicUrl ?? '',
      ...(report?.pages ?? []).map((each) => each.publicUrl),
      ...(page.pdfAttachment?.pages ?? []).map((each) => each.publicUrl),
    ];

    expect(await Promise.all(shown.map(statusOf))).toEqual([200, 200, 200, 200, 200]);
    expect(await statusOf(`${base}${files}/draftPage1`)).toBe(404);

    const image = await fetch(`${base}${files}/reportPage2`);

    expect(await image.text()).toBe('bytes of /reportPage2');
  });
});
