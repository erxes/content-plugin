import { createServer, type Server } from 'node:http';
import type * as Sdk from '@erxes/plugin-sdk';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import type * as CoreModule from '#/core.ts';
import { createApp } from '#/server.ts';
import { clientAs, newOrg, portalTokenOf } from '#/test/clients.ts';

/** Core's team members: who wrote what, and whether core answers at all. */
const team = vi.hoisted(() => ({
  down: false,
  members: new Map<string, { fullName: string | null; avatarUrl: string | null }>(),
}));

vi.mock('#/core.ts', async (importOriginal) => {
  const { portalsStandIn } = await import('#/test/portals.ts');

  return {
    ...(await importOriginal<typeof CoreModule>()),
    core: {
      forOrg: () => ({
        portals: portalsStandIn,
        files: {
          get: async ({ id }: { id: string }) => ({ id, downloadUrl: `https://bucket.test/${id}` }),
        },
        users: {
          list: async ({ ids }: { ids: string }) => {
            if (team.down) throw new Error('core is down');

            return {
              data: ids.split(',').flatMap((id) => {
                const member = team.members.get(id);

                return member
                  ? [{ id, email: `${id}@team.test`, phone: '99112233', ...member }]
                  : [];
              }),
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

const Byline = z.object({
  title: z.string(),
  authorName: z.string().nullable(),
  authorAvatarUrl: z.string().nullable(),
});

const read = async (token: string, path: string) => {
  const response = await fetch(`${base}/portal/v1${path}`, {
    headers: { 'x-portal-token': token },
  });

  return z.unknown().parse(await response.json());
};

const bylines = async (token: string) =>
  z.object({ posts: z.array(Byline) }).parse(await read(token, '/posts')).posts;

/** A website whose posts are written by the member `userId`. */
const siteBy = async (userId: string) => {
  const orgId = newOrg();
  const writer = clientAs(orgId, { userId });
  const site = await writer.websites.create({ name: 'News', languages: ['en'] });
  const token = await portalTokenOf(orgId, site.id);

  return { orgId, writer, site, token };
};

describe('post authors on websites', () => {
  it("signs a member's post with the name and photo on their profile, and nothing else of them", async () => {
    team.members.set('writer-anu', {
      fullName: 'Anu Bold',
      avatarUrl: '/core/v1/files/photoAnu/download',
    });

    const { orgId, writer, site, token } = await siteBy('writer-anu');

    await writer.posts.create({ websiteId: site.id, title: 'Budget', status: 'published' });

    const [post] = await bylines(token);

    expect(post).toMatchObject({ title: 'Budget', authorName: 'Anu Bold' });
    expect(new URL(post?.authorAvatarUrl ?? '').pathname).toBe(`/public/files/${orgId}/photoAnu`);
    expect(JSON.stringify(await read(token, '/posts'))).not.toMatch(/team\.test|99112233/u);

    const photo = await fetch(`${base}/public/files/${orgId}/photoAnu`, { redirect: 'manual' });

    expect(photo.status).toBe(302);
    expect(photo.headers.get('location')).toBe('https://bucket.test/photoAnu');
  });

  it("lists one author's published posts, page by page", async () => {
    const { orgId, writer, site, token } = await siteBy('writer-oyun');
    const other = clientAs(orgId, { userId: 'writer-other' });

    for (const title of ['First', 'Second', 'Third']) {
      await writer.posts.create({ websiteId: site.id, title, status: 'published' });
    }

    await writer.posts.create({ websiteId: site.id, title: 'Draft', status: 'draft' });
    await other.posts.create({ websiteId: site.id, title: 'Not theirs', status: 'published' });

    const Page = z.object({
      totalCount: z.number(),
      posts: z.array(z.object({ title: z.string(), authorId: z.string().nullable() })),
    });

    const page = async (query: string) => Page.parse(await read(token, `/posts?${query}`));

    expect(await page('authorId=writer-oyun&perPage=2')).toEqual({
      totalCount: 3,
      posts: [
        { title: 'Third', authorId: 'writer-oyun' },
        { title: 'Second', authorId: 'writer-oyun' },
      ],
    });
    expect(await page('authorId=writer-oyun&perPage=2&page=2')).toEqual({
      totalCount: 3,
      posts: [{ title: 'First', authorId: 'writer-oyun' }],
    });
    expect(await page('authorId=nobody')).toEqual({ totalCount: 0, posts: [] });
  });

  it('keeps a photo private while its member has no published post', async () => {
    team.members.set('writer-dorj', {
      fullName: 'Dorj',
      avatarUrl: '/core/v1/files/photoDorj/download',
    });

    const { orgId, writer, site } = await siteBy('writer-dorj');

    await writer.posts.create({ websiteId: site.id, title: 'Draft', status: 'draft' });

    expect((await fetch(`${base}/public/files/${orgId}/photoDorj`)).status).toBe(404);
  });

  it('gives an outside photo address as it is, and no name for a member core does not know', async () => {
    team.members.set('writer-saraa', {
      fullName: 'Saraa',
      avatarUrl: 'https://photos.test/saraa.jpg',
    });

    const known = await siteBy('writer-saraa');
    const unknown = await siteBy('writer-gone');

    await known.writer.posts.create({
      websiteId: known.site.id,
      title: 'Sport',
      status: 'published',
    });
    await unknown.writer.posts.create({
      websiteId: unknown.site.id,
      title: 'Old',
      status: 'published',
    });

    expect(await bylines(known.token)).toEqual([
      { title: 'Sport', authorName: 'Saraa', authorAvatarUrl: 'https://photos.test/saraa.jpg' },
    ]);
    expect(await bylines(unknown.token)).toEqual([
      { title: 'Old', authorName: null, authorAvatarUrl: null },
    ]);
  });

  it('still shows the posts, unsigned, while core does not answer', async () => {
    const { writer, site, token } = await siteBy('writer-bat');

    team.members.set('writer-bat', { fullName: 'Bat', avatarUrl: null });
    team.down = true;

    try {
      await writer.posts.create({ websiteId: site.id, title: 'Weather', status: 'published' });

      expect(await bylines(token)).toEqual([
        { title: 'Weather', authorName: null, authorAvatarUrl: null },
      ]);
    } finally {
      team.down = false;
    }
  });
});
