import { createServer, type Server } from 'node:http';
import type * as Sdk from '@erxes/plugin-sdk';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import { config } from '#/config.ts';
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
    res.writeHead(200, { 'content-type': 'image/webp' }).end(`bytes of ${req.url}`);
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

const open = (path: string) => fetch(`${base}${path}`);

const statuses = async (orgId: string, fileIds: string[]) =>
  Object.fromEntries(
    await Promise.all(
      fileIds.map(async (id) => [id, (await open(`/public/files/${orgId}/${id}`)).status] as const),
    ),
  );

const openUrl = (url: string) => open(new URL(url).pathname);

const read = async (token: string, path: string) => {
  const response = await fetch(`${base}/portal/v1${path}`, {
    headers: { 'x-portal-token': token },
  });

  return z.unknown().parse(await response.json());
};

const PublicFile = z.object({ publicUrl: z.string() });

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId);
  const site = await admin.websites.create({ name: 'Shop', languages: ['en', 'mn'] });
  const token = await portalTokenOf(orgId, site.id);

  return { orgId, admin, site, token };
};

/** A body with an image as the editor stores it, and a file link with core's origin in front. */
const bodyWith = (id: string) =>
  `<p>Map</p><img src="/core/v1/files/${id}/download" alt="Map">` +
  `<a href="https://acme.erxes.io/core/v1/files/${id}Pdf/download">Route</a>`;

describe('public files', () => {
  it('serves a published post image with no token, at the address the website API gives', async () => {
    const { orgId, admin, site, token } = await setup();

    await admin.posts.create({
      websiteId: site.id,
      title: 'Workshop',
      status: 'published',
      thumbnail: coreFile('fileThumb1'),
    });

    const { posts } = z
      .object({ posts: z.array(z.object({ thumbnail: PublicFile })) })
      .parse(await read(token, '/posts'));

    const publicUrl = posts[0]?.thumbnail.publicUrl ?? '';

    expect(new URL(publicUrl).pathname).toBe(`/public/files/${orgId}/fileThumb1`);

    const photo = await openUrl(publicUrl);

    expect(photo.status).toBe(200);
    expect(photo.headers.get('content-type')).toBe('image/webp');
    expect(await photo.text()).toBe('bytes of /fileThumb1');
  });

  it('shares a post with its SEO image and keywords, and with its thumbnail without one', async () => {
    const { orgId, admin, site, token } = await setup();

    await admin.posts.create({
      websiteId: site.id,
      title: 'Plain',
      status: 'published',
      thumbnail: coreFile('fileThumb2'),
    });
    await admin.posts.create({
      websiteId: site.id,
      title: 'Shared',
      status: 'published',
      thumbnail: coreFile('fileThumb3'),
      seoImage: coreFile('fileShare'),
      seoKeywords: ['steppe', 'summer'],
    });

    const { posts } = z
      .object({
        posts: z.array(
          z.object({ title: z.string(), seoImage: PublicFile, seoKeywords: z.array(z.string()) }),
        ),
      })
      .parse(await read(token, '/posts'));

    const shared = (title: string) => {
      const post = posts.find((each) => each.title === title);

      return {
        image: new URL(post?.seoImage.publicUrl ?? base).pathname,
        words: post?.seoKeywords,
      };
    };

    expect(shared('Plain')).toEqual({ image: `/public/files/${orgId}/fileThumb2`, words: [] });
    expect(shared('Shared')).toEqual({
      image: `/public/files/${orgId}/fileShare`,
      words: ['steppe', 'summer'],
    });
    expect(await statuses(orgId, ['fileShare'])).toEqual({ fileShare: 200 });
  });

  it('gives the images and file links inside content at their public address', async () => {
    const { orgId, admin, site, token } = await setup();

    await admin.posts.create({
      websiteId: site.id,
      title: 'Route',
      status: 'published',
      content: bodyWith('filePost'),
    });

    await admin.pages.create({
      websiteId: site.id,
      name: 'About',
      status: 'published',
      content: bodyWith('filePage'),
    });

    const Content = z.object({ content: z.string() });

    const { posts } = z.object({ posts: z.array(Content) }).parse(await read(token, '/posts'));
    const page = Content.parse(await read(token, '/pages/about'));
    const files = `${config.publicUrl}/public/files/${orgId}`;

    expect(posts[0]?.content).toBe(
      `<p>Map</p><img src="${files}/filePost" alt="Map"><a href="${files}/filePostPdf">Route</a>`,
    );
    expect(page.content).toBe(
      `<p>Map</p><img src="${files}/filePage" alt="Map"><a href="${files}/filePagePdf">Route</a>`,
    );
    expect(await statuses(orgId, ['filePost', 'filePostPdf', 'filePage'])).toEqual({
      filePost: 200,
      filePostPdf: 200,
      filePage: 200,
    });
  });

  it('serves files of the site, published pages, active categories and shown translations', async () => {
    const { orgId, admin, site, token } = await setup();

    await admin.websites.update({ id: site.id, siteLogo: coreFile('fileLogo') });
    await admin.pages.create({
      websiteId: site.id,
      name: 'About',
      status: 'published',
      images: [coreFile('filePage')],
      content: '<img src="/core/v1/files/fileInline/download">',
    });

    const group = await admin.fieldGroups.create({
      websiteId: site.id,
      label: 'Hero',
      code: 'hero',
      rules: [[{ param: 'postType', operator: 'is', value: 'category' }]],
      fields: [{ label: 'Picture', code: 'picture', type: 'image' }],
    });

    const fieldId = group.fields[0]?.id ?? '';

    await admin.categories.create({
      websiteId: site.id,
      name: 'Chairs',
      customFieldsData: [{ field: fieldId, value: coreFile('fileCategory') }],
    });
    await admin.posts.create({
      websiteId: site.id,
      title: 'Live',
      status: 'published',
      translations: [{ language: 'mn', content: '<img src="/core/v1/files/fileMn/download">' }],
    });

    await expect(
      statuses(orgId, ['fileLogo', 'filePage', 'fileInline', 'fileCategory', 'fileMn']),
    ).resolves.toEqual({
      fileLogo: 200,
      filePage: 200,
      fileInline: 200,
      fileCategory: 200,
      fileMn: 200,
    });

    const siteBody = z.object({ siteLogo: PublicFile }).parse(await read(token, '/site'));

    const [category] = z
      .array(z.object({ customFieldsMap: z.object({ hero: z.object({ picture: PublicFile }) }) }))
      .parse(await read(token, '/categories'));

    expect(new URL(siteBody.siteLogo.publicUrl).pathname).toBe(`/public/files/${orgId}/fileLogo`);
    expect(new URL(category?.customFieldsMap.hero.picture.publicUrl ?? '').pathname).toBe(
      `/public/files/${orgId}/fileCategory`,
    );
  });

  it('answers 404 for a file only drafts, inactive categories or nothing names', async () => {
    const { orgId, admin, site } = await setup();

    await admin.posts.create({
      websiteId: site.id,
      title: 'Draft',
      status: 'draft',
      thumbnail: coreFile('fileDraft'),
      translations: [
        { language: 'mn', content: '<img src="/core/v1/files/fileDraftMn/download">' },
      ],
    });
    await admin.categories.create({
      websiteId: site.id,
      name: 'Hidden',
      status: 'inactive',
      description: '<img src="/core/v1/files/fileInactive/download">',
    });
    await admin.pages.create({
      websiteId: site.id,
      name: 'Coming soon',
      coverImage: '/core/v1/files/fileDraftPage/download',
      translations: [
        { language: 'mn', content: '<img src="/core/v1/files/fileDraftPageMn/download">' },
      ],
    });

    await expect(
      statuses(orgId, [
        'fileDraft',
        'fileDraftMn',
        'fileDraftPage',
        'fileDraftPageMn',
        'fileInactive',
        'fileUnknown',
        'bad.id',
      ]),
    ).resolves.toEqual({
      fileDraft: 404,
      fileDraftMn: 404,
      fileDraftPage: 404,
      fileDraftPageMn: 404,
      fileInactive: 404,
      fileUnknown: 404,
      'bad.id': 404,
    });
  });

  it('serves a body file only by its exact id, with _ and - read as they are', async () => {
    const { orgId, admin, site } = await setup();
    const content = '<img src="/core/v1/files/f_1-a/download">';

    await admin.posts.create({ websiteId: site.id, title: 'Map', status: 'published', content });

    const seen = await statuses(orgId, ['f_1-a', 'fx1-a', 'f_1']);

    expect(seen).toEqual({ 'f_1-a': 200, 'fx1-a': 404, f_1: 404 });
  });

  it('answers 404 for a file only a post in the Trash names', async () => {
    const { orgId, admin, site } = await setup();

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Trashed',
      status: 'published',
      thumbnail: coreFile('fileTrashed'),
      translations: [
        { language: 'mn', content: '<img src="/core/v1/files/fileTrashedMn/download">' },
      ],
    });

    await admin.posts.remove({ id: post.id });

    await expect(statuses(orgId, ['fileTrashed', 'fileTrashedMn'])).resolves.toEqual({
      fileTrashed: 404,
      fileTrashedMn: 404,
    });
  });

  it("never serves one organisation's file under another's address", async () => {
    const mine = await setup();
    const theirs = await setup();

    await theirs.admin.posts.create({
      websiteId: theirs.site.id,
      title: 'Theirs',
      status: 'published',
      thumbnail: coreFile('fileTheirs'),
    });

    expect((await open(`/public/files/${theirs.orgId}/fileTheirs`)).status).toBe(200);
    expect((await open(`/public/files/${mine.orgId}/fileTheirs`)).status).toBe(404);
  });
});
