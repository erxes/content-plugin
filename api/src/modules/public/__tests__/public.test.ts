import type * as Sdk from '@erxes/plugin-sdk';
import { z } from 'zod';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import type * as CoreModule from '#/core.ts';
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
    server = createApp().listen(0, () => resolve());
  });

  const address = server.address();

  if (!address || typeof address === 'string') throw new Error('not listening on a port');

  base = `http://127.0.0.1:${address.port}/portal/v1`;
});

afterAll(() => {
  server.close();
});

const call = async (
  token: string,
  path: string,
  init: { method?: string; body?: unknown } = {},
) => {
  const response = await fetch(`${base}${path}`, {
    method: init.method ?? 'GET',
    headers: { 'x-portal-token': token, 'content-type': 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

  return { status: response.status, body: await response.json() };
};

const setup = async (portalAccess: 'read' | 'write' = 'read') => {
  const orgId = newOrg();
  const admin = clientAs(orgId);
  const site = await admin.websites.create({ name: 'Blog', languages: ['en', 'mn'], portalAccess });
  const token = await portalTokenOf(orgId, site.id);

  return { admin, site, token };
};

describe('website API', () => {
  it('needs a valid token of a portal a website runs', async () => {
    expect((await fetch(`${base}/posts`)).status).toBe(401);
    await expect(call('forged', '/posts')).resolves.toMatchObject({ status: 401 });

    const { token } = await setup();
    const [orgId] = token.split('|');

    // A portal with no website here, or the same portal in another organisation.
    await expect(call(`${orgId}|portal-other`, '/posts')).resolves.toMatchObject({ status: 401 });
    await expect(call(token.replace(/^[^|]+/u, newOrg()), '/posts')).resolves.toMatchObject({
      status: 401,
    });
  });

  it('shows published posts only, in the asked language', async () => {
    const { admin, site, token } = await setup();

    const shown = await admin.posts.create({
      websiteId: site.id,
      title: 'Shown',
      status: 'published',
      translations: [{ language: 'mn', title: 'Харагдана' }],
    });

    await admin.posts.create({ websiteId: site.id, title: 'Hidden', status: 'draft' });

    const en = await call(token, '/posts');
    const mn = await call(token, '/posts?language=mn');

    expect(en.body).toMatchObject({
      totalCount: 1,
      posts: [{ id: shown.id, title: 'Shown', type: 'post' }],
    });
    expect(mn.body).toMatchObject({ posts: [{ title: 'Харагдана' }], language: 'mn' });

    const [first] = z
      .object({ posts: z.array(z.record(z.string(), z.unknown())) })
      .parse(en.body).posts;

    expect(first).not.toHaveProperty('orgId');
    await expect(call(token, '/posts?language=de')).resolves.toMatchObject({ status: 400 });
  });

  it('searches the title, excerpt and text, and translations only in their language', async () => {
    const { admin, site, token } = await setup();

    const naadam = await admin.posts.create({
      websiteId: site.id,
      title: 'Naadam opens',
      content: '<p>Улаанбаатар хотод наадам нээгдлээ</p>',
      status: 'published',
      translations: [{ language: 'mn', title: 'Их баяр эхэллээ' }],
    });

    await admin.posts.create({
      websiteId: site.id,
      title: 'Weather',
      excerpt: 'Цаг агаар дулаарна',
      status: 'published',
    });

    const search = (query: string, language = '') =>
      call(
        token,
        `/posts?search=${encodeURIComponent(query)}${language && `&language=${language}`}`,
      );

    await expect(search('наадам')).resolves.toMatchObject({
      body: { totalCount: 1, posts: [{ id: naadam.id }] },
    });
    await expect(search('ДУЛААРНА')).resolves.toMatchObject({ body: { totalCount: 1 } });
    await expect(search('opens')).resolves.toMatchObject({ body: { totalCount: 1 } });
    // A translation's words find the post in its language, not in the default one.
    await expect(search('эхэллээ', 'mn')).resolves.toMatchObject({ body: { totalCount: 1 } });
    await expect(search('эхэллээ')).resolves.toMatchObject({ body: { totalCount: 0 } });
  });

  it('searches by words and their starts, not inside words or tags, and Chinese anywhere', async () => {
    const { admin, site, token } = await setup();

    const mongolia = await admin.posts.create({
      websiteId: site.id,
      title: 'Монголын эдийн засаг',
      content: '<p><strong>Өсөлт</strong> үргэлжилнэ</p>',
      status: 'published',
    });

    const chinese = await admin.posts.create({
      websiteId: site.id,
      title: '新闻',
      content: '<p>中华人民共和国主席</p>',
      status: 'published',
    });

    const search = async (query: string) => {
      const { status, body } = await call(token, `/posts?search=${encodeURIComponent(query)}`);

      expect(status).toBe(200);

      return z
        .object({ posts: z.array(z.object({ id: z.string() })) })
        .parse(body)
        .posts.map((post) => post.id);
    };

    // A word's start finds it, in any case; several words must all appear.
    await expect(search('монгол')).resolves.toEqual([mongolia.id]);
    await expect(search('ӨСӨЛТ үргэлж')).resolves.toEqual([mongolia.id]);
    await expect(search('монгол улс')).resolves.toEqual([]);
    // Not the middle of a word, nor the post's HTML.
    await expect(search('нгол')).resolves.toEqual([]);
    await expect(search('strong')).resolves.toEqual([]);
    // Chinese has no spaces between words: it matches anywhere in the text.
    await expect(search('人民')).resolves.toEqual([chinese.id]);
    // Only punctuation, or tsquery syntax, finds nothing and never fails.
    await expect(search('!!!')).resolves.toEqual([]);
    await expect(search("a' & | :* (")).resolves.toEqual([]);
  });

  it('never sends the search column out', async () => {
    const { admin, site, token } = await setup();

    await admin.posts.create({ websiteId: site.id, title: 'Plain', status: 'published' });

    const { body } = await call(token, '/posts');

    const [post] = z
      .object({ posts: z.array(z.record(z.string(), z.unknown())) })
      .parse(body).posts;

    expect(post).toBeDefined();
    expect(Object.keys(post ?? {})).not.toContain('searchVector');
  });

  it('finds a post by slug, number or id', async () => {
    const { admin, site, token } = await setup();

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Hello world',
      status: 'published',
    });

    await expect(call(token, '/posts/hello-world?by=slug')).resolves.toMatchObject({
      status: 200,
      body: { id: post.id },
    });
    await expect(call(token, '/posts/1?by=number')).resolves.toMatchObject({
      body: { id: post.id },
    });
    await expect(call(token, `/posts/${post.id}`)).resolves.toMatchObject({
      body: { id: post.id },
    });
    await expect(call(token, '/posts/nope?by=slug')).resolves.toMatchObject({ status: 404 });
  });

  it('counts views and reactions', async () => {
    const { admin, site, token } = await setup();

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Liked',
      status: 'published',
      reactions: ['like'],
    });

    await call(token, `/posts/${post.id}/views`, { method: 'POST' });
    await expect(call(token, `/posts/${post.id}/views`, { method: 'POST' })).resolves.toMatchObject(
      {
        body: { viewCount: 2 },
      },
    );
    await expect(
      call(token, `/posts/${post.id}/reactions`, { method: 'POST', body: { reaction: 'like' } }),
    ).resolves.toMatchObject({ body: { reactionCounts: { like: 1 } } });
    await expect(
      call(token, `/posts/${post.id}/reactions`, { method: 'POST', body: { reaction: 'wow' } }),
    ).resolves.toMatchObject({ status: 400 });
    await expect(call(token, '/posts/most-viewed')).resolves.toMatchObject({
      body: [{ id: post.id }],
    });
  });

  it('shows published pages only, by list, id or slug', async () => {
    const { admin, site, token } = await setup();

    const shown = await admin.pages.create({
      websiteId: site.id,
      name: 'About',
      status: 'published',
    });

    const draft = await admin.pages.create({ websiteId: site.id, name: 'Careers' });

    expect(draft.status).toBe('draft');
    await expect(call(token, '/pages')).resolves.toMatchObject({
      status: 200,
      body: [{ id: shown.id }],
    });
    await expect(call(token, '/pages/about')).resolves.toMatchObject({ body: { id: shown.id } });

    for (const path of [`/pages/${draft.id}`, '/pages/careers']) {
      await expect(call(token, path)).resolves.toMatchObject({ status: 404 });
    }

    await admin.pages.update({ id: draft.id, status: 'published' });
    await expect(call(token, '/pages/careers')).resolves.toMatchObject({ body: { id: draft.id } });
  });

  it("adds a site's page as a draft unless it says published", async () => {
    const { token } = await setup('write');

    await expect(
      call(token, '/pages', { method: 'POST', body: { name: 'Later' } }),
    ).resolves.toMatchObject({ status: 200, body: { status: 'draft' } });
    await expect(
      call(token, '/pages', { method: 'POST', body: { name: 'Now', status: 'published' } }),
    ).resolves.toMatchObject({ status: 200, body: { status: 'published' } });
    await expect(
      call(token, '/pages', { method: 'POST', body: { name: 'Odd', status: 'hidden' } }),
    ).resolves.toMatchObject({ status: 400 });
  });

  it('writes only when the website gives its portal write access', async () => {
    const read = await setup('read');
    const write = await setup('write');

    await expect(
      call(read.token, '/posts', { method: 'POST', body: { title: 'No' } }),
    ).resolves.toMatchObject({ status: 403 });

    // With no customer it has no author, so it waits for an editor even when it asks to go live.
    const created = await call(write.token, '/posts', {
      method: 'POST',
      body: { title: 'From the site', status: 'published' },
    });

    expect(created).toMatchObject({
      status: 200,
      body: { title: 'From the site', authorKind: 'website', authorId: null, status: 'draft' },
    });
    await expect(
      call(write.token, '/tags', { method: 'POST', body: { name: 'Hot' } }),
    ).resolves.toMatchObject({ body: { slug: 'hot' } });
  });

  it('refuses every call while the website API is off, at both addresses', async () => {
    const { admin, site, token } = await setup('write');

    await admin.websites.update({ id: site.id, portalApiEnabled: false });

    await expect(call(token, '/posts')).resolves.toMatchObject({
      status: 403,
      body: { code: 'FORBIDDEN', message: 'The website API is off for this website' },
    });
    await expect(
      call(token, '/posts', { method: 'POST', body: { title: 'No' } }),
    ).resolves.toMatchObject({ status: 403 });

    const old = await fetch(`${base.replace('/portal/v1', '/public/v1')}/posts`, {
      headers: { 'x-portal-token': token },
    });

    expect(old.status).toBe(403);

    await admin.websites.update({ id: site.id, portalApiEnabled: true });
    await expect(call(token, '/posts')).resolves.toMatchObject({ status: 200 });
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

    await expect(call(mine.token, `/posts/${post.id}?by=id`)).resolves.toMatchObject({
      status: 404,
    });
    await expect(
      call(mine.token, `/menus/${menu.id}`, { method: 'DELETE' }),
    ).resolves.toMatchObject({
      status: 404,
    });
    await expect(
      call(mine.token, '/translations', {
        method: 'PUT',
        body: { objectType: 'post', objectId: post.id, language: 'mn', title: 'X' },
      }),
    ).resolves.toMatchObject({ status: 404 });
  });

  it('shows the site without its members or access', async () => {
    const { token, site } = await setup();
    const { body } = await call(token, '/site');

    expect(body).toMatchObject({ id: site.id, language: 'en' });
    expect(body).not.toHaveProperty('memberIds');
    expect(body).not.toHaveProperty('accessPolicy');
  });
});
