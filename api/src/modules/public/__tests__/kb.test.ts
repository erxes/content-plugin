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

const setup = async () => {
  const admin = clientAs(newOrg());
  const site = await admin.websites.create({ name: 'Help', languages: ['en', 'mn'] });
  const { key } = await admin.websiteKeys.replace({ websiteId: site.id, access: 'read' });
  const topic = await admin.kbTopics.create({
    websiteId: site.id,
    title: 'Help center',
    translations: [{ language: 'mn', title: 'Тусламж' }],
  });
  const category = await admin.kbCategories.create({ topicId: topic.id, title: 'Account' });
  const shown = await admin.kbArticles.create({
    websiteId: site.id,
    categoryId: category.id,
    title: 'Change your email',
    status: 'published',
    reactions: ['like'],
  });

  await admin.kbArticles.create({ websiteId: site.id, categoryId: category.id, title: 'Draft' });
  await admin.kbArticles.create({
    websiteId: site.id,
    categoryId: category.id,
    title: 'Members only',
    status: 'published',
    isPrivate: true,
  });

  return { admin, site, key, topic, category, shown };
};

describe('website knowledge base API', () => {
  it('lists topics and a topic with its categories in the asked language', async () => {
    const { key, topic, category } = await setup();

    await expect(call(key, '/kb/topics?language=mn')).resolves.toMatchObject({
      status: 200,
      body: [{ id: topic.id, title: 'Тусламж' }],
    });
    await expect(call(key, `/kb/topics/${topic.slug}`)).resolves.toMatchObject({
      status: 200,
      body: { id: topic.id, categories: [{ id: category.id, articleCount: 1 }] },
    });
    await expect(call(key, '/kb/topics/nope')).resolves.toMatchObject({ status: 404 });
  });

  it('shows published public articles only and counts views', async () => {
    const { key, topic, shown } = await setup();

    await expect(call(key, `/kb/articles?topicId=${topic.id}`)).resolves.toMatchObject({
      body: { totalCount: 1, articles: [{ id: shown.id }] },
    });
    await expect(call(key, `/kb/articles/${shown.slug}`)).resolves.toMatchObject({
      status: 200,
      body: { id: shown.id, viewCount: 1 },
    });
    await expect(call(key, '/kb/articles/members-only')).resolves.toMatchObject({ status: 404 });
    await expect(call(key, '/kb/articles/draft')).resolves.toMatchObject({ status: 404 });
  });

  it('takes only the reactions an article turned on', async () => {
    const { key, shown } = await setup();
    const react = (reaction: string, action = 'add') =>
      call(key, `/kb/articles/${shown.id}/reactions`, {
        method: 'POST',
        body: { reaction, action },
      });

    await expect(react('like')).resolves.toMatchObject({
      status: 200,
      body: { reactionCounts: { like: 1 } },
    });
    await expect(react('like', 'remove')).resolves.toMatchObject({
      body: { reactionCounts: {} },
    });
    await expect(react('love')).resolves.toMatchObject({ status: 400 });
  });
});
