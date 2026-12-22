import { createServer, type Server } from 'node:http';
import type * as Sdk from '@erxes/plugin-sdk';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { config } from '#/config.ts';
import type * as CoreModule from '#/core.ts';
import { watermarkPost } from '#/modules/watermarks/job.ts';
import { createApp } from '#/server.ts';
import { clientAs, jobsOf, newOrg } from '#/test/clients.ts';

/** Core's files and the storage bucket behind them: a file's bytes are kept by its id. */
const storage = vi.hoisted(() => ({
  url: '',
  files: new Map<string, { name: string; type: string; bytes: Buffer }>(),
  uploads: 0,
}));

vi.mock('#/core.ts', async (importOriginal) => {
  const { portalsStandIn } = await import('#/test/portals.ts');

  return {
    ...(await importOriginal<typeof CoreModule>()),
    core: {
      forOrg: () => ({
        portals: portalsStandIn,
        files: {
          get: async ({ id }: { id: string }) => {
            const file = storage.files.get(id);

            if (!file) throw new Error(`no file ${id}`);

            return {
              id,
              name: file.name,
              contentType: file.type,
              // Core's local storage, as core gives it to plugins: under its public address,
              // which the plugin can't reach, and answered at CORE_URL.
              downloadUrl: `http://127.0.0.1:9/core/v1/files/signed/${id}`,
            };
          },
          createUpload: async (input: { name: string; contentType: string }) => {
            storage.uploads += 1;
            const id = `copy${storage.uploads}`;
            storage.files.set(id, {
              name: input.name,
              type: input.contentType,
              bytes: Buffer.of(),
            });

            // Core's local storage signs uploads to itself, with no origin in front.
            return { file: { id }, upload: { method: 'PUT', url: `/${id}`, headers: {} } };
          },
          complete: async ({ id }: { id: string }) => ({ id }),
          remove: async ({ id }: { id: string }) => {
            storage.files.delete(id);

            return { id };
          },
        },
      }),
    },
  };
});

vi.mock('@erxes/plugin-sdk', async (importOriginal) =>
  (await import('#/test/portals.ts')).sdkStandIn(await importOriginal<typeof Sdk>()),
);

/** The stored file a storage link names: a bucket's `/<id>`, or core's signed `/core/v1/files/signed/<id>`. */
const fileIdAt = (path: string) => path.replace(/^\/(?:core\/v1\/files\/signed\/)?/u, '');

let base = '';
let app: Server;
let bucket: Server;
let coreUrl = '';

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
    const id = fileIdAt(req.url ?? '');
    const file = storage.files.get(id);

    if (!file) return void res.writeHead(404).end();

    if (req.method === 'PUT') {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => {
        storage.files.set(id, { ...file, bytes: Buffer.concat(chunks) });
        res.writeHead(200).end();
      });

      return;
    }

    res.writeHead(200, { 'content-type': file.type }).end(file.bytes);
  });
  storage.url = await listen(bucket);
  coreUrl = config.coreUrl;
  config.coreUrl = storage.url;
  app = createServer(createApp());
  base = await listen(app);
});

afterAll(() => {
  config.coreUrl = coreUrl;
  app.close();
  bucket.close();
});

beforeEach(() => {
  storage.files.clear();
  storage.uploads = 0;
});

const WHITE = { r: 255, g: 255, b: 255 };
const RED = { r: 255, g: 0, b: 0, alpha: 1 };

/** Puts a file in storage, as a member's upload does, and returns it as a post names it. */
const upload = async (id: string, type: string, bytes: Buffer) => {
  storage.files.set(id, { name: id, type, bytes });

  return { url: `/core/v1/files/${id}/download`, name: id, type };
};

const photo = (id: string) =>
  sharp({ create: { width: 400, height: 300, channels: 3, background: WHITE } })
    .jpeg()
    .toBuffer()
    .then((bytes) => upload(id, 'image/jpeg', bytes));

const pngLogo = () =>
  sharp({ create: { width: 100, height: 50, channels: 4, background: RED } })
    .png()
    .toBuffer()
    .then((bytes) => upload('logo', 'image/png', bytes));

const watermarkOf = async () => ({
  logo: await pngLogo(),
  position: 'bottom-right' as const,
  size: 25,
  opacity: 100,
});

/** Where the public address of a file sends a website: the stored file it serves. */
const servedId = async (orgId: string, fileId: string) => {
  const response = await fetch(`${base}/public/files/${orgId}/${fileId}`, { redirect: 'manual' });

  return fileIdAt(new URL(response.headers.get('location') ?? '').pathname);
};

/** The colour of one pixel of a stored image. */
const pixelOf = async (fileId: string, left: number, top: number) => {
  const file = storage.files.get(fileId);

  if (!file) throw new Error(`no file ${fileId}`);

  const { data } = await sharp(file.bytes)
    .extract({ left, top, width: 1, height: 1 })
    .raw()
    .toBuffer({ resolveWithObject: true });

  return { r: data[0] ?? 0, g: data[1] ?? 0, b: data[2] ?? 0 };
};

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId);
  const site = await admin.websites.create({ name: 'News', kind: 'news', languages: ['en', 'mn'] });

  return { orgId, admin, site };
};

describe('watermark settings', () => {
  it('stamps when the watermark was turned on, keeps it while on and clears it when off', async () => {
    const { admin, site } = await setup();

    expect(site.watermarkSince).toBeNull();

    const on = await admin.websites.update({ id: site.id, watermark: await watermarkOf() });
    expect(on.watermark).toMatchObject({ position: 'bottom-right', size: 25, opacity: 100 });
    expect(on.watermarkSince).not.toBeNull();

    const moved = await admin.websites.update({
      id: site.id,
      watermark: { ...(await watermarkOf()), position: 'top-left' },
    });

    expect(moved.watermarkSince).toEqual(on.watermarkSince);

    const off = await admin.websites.update({ id: site.id, watermark: null });
    expect(off).toMatchObject({ watermark: null, watermarkSince: null });
  });

  it('takes only a PNG logo', async () => {
    const { admin, site } = await setup();
    const logo = await photo('jpegLogo');

    await expect(
      admin.websites.update({
        id: site.id,
        watermark: { logo, position: 'center', size: 20, opacity: 50 },
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
});

describe('watermarking a post', () => {
  it('marks the thumbnail, gallery and images in the text of every language, once', async () => {
    const { orgId, admin, site } = await setup();
    await admin.websites.update({ id: site.id, watermark: await watermarkOf() });

    const [thumbnail, gallery, inline, translated] = await Promise.all([
      photo('thumb'),
      photo('gallery'),
      photo('inline'),
      photo('translated'),
    ]);

    const gif = await upload('anim', 'image/gif', Buffer.from('GIF89a'));

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Flood',
      status: 'published',
      thumbnail,
      images: [gallery, gif],
      content: `<p>Rain</p><img src="${inline.url}" alt="River">`,
      translations: [
        { language: 'mn', title: 'Үер', content: `<img alt="Гол" src="${translated.url}">` },
      ],
    });

    expect(await jobsOf(orgId)).toContainEqual(
      expect.objectContaining({ name: 'posts.watermark', payload: { postId: post.id } }),
    );

    await watermarkPost(orgId, post.id);

    const served = await Promise.all(
      ['thumb', 'gallery', 'inline', 'translated', 'anim'].map((id) => servedId(orgId, id)),
    );

    expect(served.slice(0, 4).every((id) => id.startsWith('copy'))).toBe(true);
    expect(new Set(served).size).toBe(5);
    // A GIF is served as it was uploaded.
    expect(served[4]).toBe('anim');

    // The logo is 100 px wide (25 % of 400), 12 px in from the bottom right corner.
    const copy = served[0] ?? '';
    const onLogo = await pixelOf(copy, 338, 263);
    expect(onLogo.r).toBeGreaterThan(200);
    expect(onLogo.g).toBeLessThan(60);
    expect(await pixelOf(copy, 20, 20)).toMatchObject({ r: 255, g: 255, b: 255 });

    // Members keep the original.
    expect(await pixelOf('thumb', 338, 263)).toMatchObject({ r: 255, g: 255, b: 255 });

    await watermarkPost(orgId, post.id);
    expect(storage.uploads).toBe(4);
  });

  it('leaves posts published before the watermark was turned on, and drafts', async () => {
    const { orgId, admin, site } = await setup();
    const thumbnail = await photo('old');

    const old = await admin.posts.create({
      websiteId: site.id,
      title: 'Old news',
      status: 'published',
      thumbnail,
    });

    await admin.websites.update({ id: site.id, watermark: await watermarkOf() });
    await admin.posts.update({ id: old.id, title: 'Old news, updated' });
    await watermarkPost(orgId, old.id);

    const draft = await admin.posts.create({
      websiteId: site.id,
      title: 'Draft',
      status: 'draft',
      thumbnail: await photo('draft'),
    });

    await watermarkPost(orgId, draft.id);

    expect(storage.uploads).toBe(0);
    expect(await servedId(orgId, 'old')).toBe('old');
    expect(await jobsOf(orgId)).not.toContainEqual(
      expect.objectContaining({ name: 'posts.watermark' }),
    );
  });

  it('leaves the images a member turned it off for, and drops a copy made before', async () => {
    const { orgId, admin, site } = await setup();
    await admin.websites.update({ id: site.id, watermark: await watermarkOf() });

    const [thumbnail, plain, marked] = await Promise.all([
      photo('cover'),
      photo('plain'),
      photo('marked'),
    ]);

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Portraits',
      status: 'published',
      thumbnail,
      content: `<img src="${plain.url}" data-watermark="off"><img src="${marked.url}">`,
    });

    await watermarkPost(orgId, post.id);

    expect(await servedId(orgId, 'plain')).toBe('plain');
    expect(await servedId(orgId, 'marked')).toMatch(/^copy/u);

    const coverCopy = await servedId(orgId, 'cover');

    expect(coverCopy).toMatch(/^copy/u);

    await admin.posts.update({ id: post.id, thumbnailWatermark: false });
    await watermarkPost(orgId, post.id);

    expect(await servedId(orgId, 'cover')).toBe('cover');
    expect(storage.files.has(coverCopy)).toBe(false);
  });

  it('leaves the body and gallery images the post turns it off for, in every language', async () => {
    const { orgId, admin, site } = await setup();
    await admin.websites.update({ id: site.id, watermark: await watermarkOf() });

    const [portrait, scene, kept] = await Promise.all([
      photo('portrait'),
      photo('scene'),
      photo('kept'),
    ]);

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Portraits',
      status: 'published',
      images: [scene],
      content: `<img src="${portrait.url}"><img src="${kept.url}">`,
      translations: [{ language: 'mn', title: 'Хөрөг', content: `<img src="${portrait.url}">` }],
    });

    await watermarkPost(orgId, post.id);

    const copies = await admin.watermarks.copies({
      postId: post.id,
      fileIds: ['portrait', 'scene', 'kept', 'other'],
    });

    expect(copies.fileIds.toSorted()).toEqual(['kept', 'portrait', 'scene']);

    const portraitCopy = await servedId(orgId, 'portrait');

    await admin.posts.update({ id: post.id, watermarkOff: ['portrait', 'scene'] });
    await watermarkPost(orgId, post.id);

    expect(await servedId(orgId, 'portrait')).toBe('portrait');
    expect(await servedId(orgId, 'scene')).toBe('scene');
    expect(await servedId(orgId, 'kept')).toMatch(/^copy/u);
    expect(storage.files.has(portraitCopy)).toBe(false);
    await expect(
      admin.watermarks.copies({ postId: post.id, fileIds: ['portrait', 'scene', 'kept'] }),
    ).resolves.toEqual({ fileIds: ['kept'] });

    // Turned back on, the next save makes the copies again.
    await admin.posts.update({ id: post.id, watermarkOff: [] });
    await watermarkPost(orgId, post.id);

    expect(await servedId(orgId, 'portrait')).toMatch(/^copy/u);
  });
});
