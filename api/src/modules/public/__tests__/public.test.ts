import { z } from 'zod';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { createApp } from '#/server.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

let base = '';
let server: ReturnType<ReturnType<typeof createApp>['listen']>;

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server = createApp().listen(0, () => resolve());
  });

  const address = server.address();

  if (!address || typeof address === 'string') throw new Error('not listening on a port');

  base = `http://127.0.0.1:${address.port}/public/v1`;
});

afterAll(() => {
  server.close();
});

const call = async (key: string, path: string, init: { method?: string; body?: unknown } = {}) => {
  const response = await fetch(`${base}${path}`, {
    method: init.method ?? 'GET',
    headers: { 'x-api-key': key, 'content-type': 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

  return { status: response.status, body: await response.json() };
};

const setup = async (access: 'read' | 'write' = 'read') => {
  const admin = clientAs(newOrg());
  const site = await admin.websites.create({ name: 'Blog', languages: ['en', 'mn'] });
  const { key } = await admin.websiteKeys.replace({ websiteId: site.id, access });

  return { admin, site, key };
};

describe('website API', () => {
  it('needs a valid key', async () => {
    expect((await fetch(`${base}/posts`)).status).toBe(401);
    await expect(call('ck_forged', '/posts')).resolves.toMatchObject({ status: 401 });

    const { key } = await setup();
    const forged = `${key.slice(0, -64)}${'0'.repeat(64)}`;

    await expect(call(forged, '/posts')).resolves.toMatchObject({ status: 401 });
  });

  it('shows published posts only, in the asked language', async () => {
    const { admin, site, key } = await setup();

    const shown = await admin.posts.create({
      websiteId: site.id,
      title: 'Shown',
      status: 'published',
      translations: [{ language: 'mn', title: 'Харагдана' }],
    });

    await admin.posts.create({ websiteId: site.id, title: 'Hidden', status: 'draft' });

    const en = await call(key, '/posts');
    const mn = await call(key, '/posts?language=mn');

    expect(en.body).toMatchObject({
      totalCount: 1,
      posts: [{ id: shown.id, title: 'Shown', type: 'post' }],
    });
    expect(mn.body).toMatchObject({ posts: [{ title: 'Харагдана' }], language: 'mn' });

    const [first] = z
      .object({ posts: z.array(z.record(z.string(), z.unknown())) })
      .parse(en.body).posts;

    expect(first).not.toHaveProperty('orgId');
    await expect(call(key, '/posts?language=de')).resolves.toMatchObject({ status: 400 });
  });

  it('finds a post by slug, number or id', async () => {
    const { admin, site, key } = await setup();

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Hello world',
      status: 'published',
    });

    await expect(call(key, '/posts/hello-world?by=slug')).resolves.toMatchObject({
      status: 200,
      body: { id: post.id },
    });
    await expect(call(key, '/posts/1?by=number')).resolves.toMatchObject({ body: { id: post.id } });
    await expect(call(key, `/posts/${post.id}`)).resolves.toMatchObject({ body: { id: post.id } });
    await expect(call(key, '/posts/nope?by=slug')).resolves.toMatchObject({ status: 404 });
  });

  it('counts views and reactions', async () => {
    const { admin, site, key } = await setup();

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Liked',
      status: 'published',
      reactions: ['like'],
    });

    await call(key, `/posts/${post.id}/views`, { method: 'POST' });
    await expect(call(key, `/posts/${post.id}/views`, { method: 'POST' })).resolves.toMatchObject({
      body: { viewCount: 2 },
    });
    await expect(
      call(key, `/posts/${post.id}/reactions`, { method: 'POST', body: { reaction: 'like' } }),
    ).resolves.toMatchObject({ body: { reactionCounts: { like: 1 } } });
    await expect(
      call(key, `/posts/${post.id}/reactions`, { method: 'POST', body: { reaction: 'wow' } }),
    ).resolves.toMatchObject({ status: 400 });
    await expect(call(key, '/posts/most-viewed')).resolves.toMatchObject({
      body: [{ id: post.id }],
    });
  });

  it('shows published pages only, by list, id or slug', async () => {
    const { admin, site, key } = await setup();

    const shown = await admin.pages.create({
      websiteId: site.id,
      name: 'About',
      status: 'published',
    });

    const draft = await admin.pages.create({ websiteId: site.id, name: 'Careers' });

    expect(draft.status).toBe('draft');
    await expect(call(key, '/pages')).resolves.toMatchObject({
      status: 200,
      body: [{ id: shown.id }],
    });
    await expect(call(key, '/pages/about')).resolves.toMatchObject({ body: { id: shown.id } });

    for (const path of [`/pages/${draft.id}`, '/pages/careers']) {
      await expect(call(key, path)).resolves.toMatchObject({ status: 404 });
    }

    await admin.pages.update({ id: draft.id, status: 'published' });
    await expect(call(key, '/pages/careers')).resolves.toMatchObject({ body: { id: draft.id } });
  });

  it("adds a site's page as a draft unless it says published", async () => {
    const { key } = await setup('write');

    await expect(
      call(key, '/pages', { method: 'POST', body: { name: 'Later' } }),
    ).resolves.toMatchObject({ status: 200, body: { status: 'draft' } });
    await expect(
      call(key, '/pages', { method: 'POST', body: { name: 'Now', status: 'published' } }),
    ).resolves.toMatchObject({ status: 200, body: { status: 'published' } });
    await expect(
      call(key, '/pages', { method: 'POST', body: { name: 'Odd', status: 'hidden' } }),
    ).resolves.toMatchObject({ status: 400 });
  });

  it('writes only with a write key', async () => {
    const read = await setup('read');
    const write = await setup('write');

    await expect(
      call(read.key, '/posts', { method: 'POST', body: { title: 'No' } }),
    ).resolves.toMatchObject({ status: 403 });

    const created = await call(write.key, '/posts', {
      method: 'POST',
      body: { title: 'From the site' },
    });

    expect(created).toMatchObject({
      status: 200,
      body: { title: 'From the site', authorKind: 'website', authorId: null, status: 'draft' },
    });
    await expect(
      call(write.key, '/tags', { method: 'POST', body: { name: 'Hot' } }),
    ).resolves.toMatchObject({ body: { slug: 'hot' } });
  });

  it("never shows or changes another website's content", async () => {
    const mine = await setup('write');
    const theirs = await setup('write');

    const post = await theirs.admin.posts.create({
      websiteId: theirs.site.id,
      title: 'Theirs',
      status: 'published',
    });

    const menu = await theirs.admin.menus.create({
      websiteId: theirs.site.id,
      kind: 'main',
      label: 'Theirs',
    });

    await expect(call(mine.key, `/posts/${post.id}?by=id`)).resolves.toMatchObject({ status: 404 });
    await expect(call(mine.key, `/menus/${menu.id}`, { method: 'DELETE' })).resolves.toMatchObject({
      status: 404,
    });
    await expect(
      call(mine.key, '/translations', {
        method: 'PUT',
        body: { objectType: 'post', objectId: post.id, language: 'mn', title: 'X' },
      }),
    ).resolves.toMatchObject({ status: 404 });
  });

  it('shows the site without its members or access', async () => {
    const { key, site } = await setup();
    const { body } = await call(key, '/site');

    expect(body).toMatchObject({ id: site.id, language: 'en' });
    expect(body).not.toHaveProperty('memberIds');
    expect(body).not.toHaveProperty('accessPolicy');
  });
});
