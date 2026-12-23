import type * as Sdk from '@erxes/plugin-sdk';
import { z } from 'zod';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import type * as CoreModule from '#/core.ts';
import { PERMISSIONS as P } from '#/core.ts';
import { createApp } from '#/server.ts';
import { clientAs, newOrg, portalTokenOf } from '#/test/clients.ts';

vi.mock('#/core.ts', async (importOriginal) => {
  const { portalsStandIn } = await import('#/test/portals.ts');

  return {
    ...(await importOriginal<typeof CoreModule>()),
    core: { forOrg: () => ({ portals: portalsStandIn }) },
  };
});

vi.mock('@erxes/plugin-sdk', async (importOriginal) =>
  (await import('#/test/portals.ts')).sdkStandIn(await importOriginal<typeof Sdk>()),
);

let base = '';
let server: ReturnType<ReturnType<typeof createApp>['listen']>;

beforeAll(async () => {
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

const Listed = z.object({ posts: z.array(z.object({ title: z.string() })) });

/** Featured news with posts A to D published in that order, and Sports with one post. */
const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin' });
  const site = await admin.websites.create({ name: 'News' });
  const token = await portalTokenOf(orgId, site.id);
  const featured = await admin.categories.create({ websiteId: site.id, name: 'Featured news' });
  const sports = await admin.categories.create({ websiteId: site.id, name: 'Sports' });

  const post = (title: string, categoryIds = [featured.id]) =>
    admin.posts.create({ websiteId: site.id, title, categoryIds, status: 'published' });

  const a = await post('A');
  const b = await post('B');
  const c = await post('C');
  const d = await post('D');
  const goal = await post('Goal', [sports.id]);

  /** What the website gets at this portal path. */
  const read = async (path: string): Promise<unknown> => {
    const response = await fetch(`${base}/portal/v1${path}`, {
      headers: { 'x-portal-token': token },
    });

    return response.json();
  };

  /** The titles the website gets for a category's list, in order. */
  const titles = async (query: string) =>
    Listed.parse(await read(`/posts?${query}`)).posts.map((item) => item.title);

  return { orgId, admin, site, featured, sports, posts: { a, b, c, d, goal }, read, titles };
};

describe("a category's pinned posts", () => {
  it('lead its list on the website in their order, and the rest follow newest first', async () => {
    const { admin, featured, posts, titles } = await setup();

    expect(await titles(`categoryIds=${featured.id}`)).toEqual(['D', 'C', 'B', 'A']);

    const pinned = await admin.categoryPins.set({
      id: featured.id,
      postIds: [posts.a.id, posts.c.id],
    });

    expect(pinned.map((post) => post.title)).toEqual(['A', 'C']);
    expect(await titles(`categoryIds=${featured.id}`)).toEqual(['A', 'C', 'D', 'B']);
    expect(await titles(`categoryIds=${featured.id}&perPage=1&page=2`)).toEqual(['C']);
  });

  it('only order lists of that one category', async () => {
    const { admin, featured, sports, posts, titles } = await setup();

    await admin.categoryPins.set({ id: featured.id, postIds: [posts.a.id] });

    expect(await titles('')).toEqual(['Goal', 'D', 'C', 'B', 'A']);
    expect(await titles(`categoryIds=${featured.id},${sports.id}`)).toEqual([
      'Goal',
      'D',
      'C',
      'B',
      'A',
    ]);
  });

  it('take only posts in the category, and drop one that leaves it', async () => {
    const { admin, featured, posts } = await setup();

    await expect(
      admin.categoryPins.set({ id: featured.id, postIds: [posts.goal.id] }),
    ).rejects.toMatchObject({ status: 400 });

    await admin.categoryPins.set({ id: featured.id, postIds: [posts.b.id, posts.a.id] });
    await admin.posts.update({ id: posts.b.id, categoryIds: [] });

    const pinned = await admin.categoryPins.get({ id: featured.id });

    expect(pinned.map((post) => post.title)).toEqual(['A']);
  });

  it('stay off the category as the website reads it, so drafts are not named', async () => {
    const { admin, featured, posts, read } = await setup();

    await admin.categoryPins.set({ id: featured.id, postIds: [posts.a.id] });
    await admin.posts.update({ id: posts.a.id, status: 'draft' });

    expect(await read(`/categories/${featured.id}`)).not.toHaveProperty('pinnedPostIds');
    const listed = z.array(z.record(z.string(), z.unknown())).parse(await read('/categories'));

    expect(listed.map((category) => 'pinnedPostIds' in category)).toEqual([false, false]);
  });

  it('are set by members who approve posts, within their categories', async () => {
    const { orgId, admin, site, featured, sports, posts } = await setup();

    const writer = clientAs(orgId, {
      userId: 'writer',
      permissions: [P.view, P.publish, P.edit, P.allLanguages],
    });

    await expect(
      writer.categoryPins.set({ id: featured.id, postIds: [posts.a.id] }),
    ).rejects.toMatchObject({ status: 403 });
    expect(await writer.categoryPins.get({ id: featured.id })).toEqual([]);

    const editor = clientAs(orgId, { userId: 'sports-editor' });

    await admin.categoryAccess.set({
      websiteId: site.id,
      userId: 'sports-editor',
      categoryIds: [sports.id],
    });

    await expect(
      editor.categoryPins.set({ id: featured.id, postIds: [posts.a.id] }),
    ).rejects.toMatchObject({ status: 403 });

    const pinned = await editor.categoryPins.set({ id: sports.id, postIds: [posts.goal.id] });

    expect(pinned.map((post) => post.title)).toEqual(['Goal']);
  });
});
