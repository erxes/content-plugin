import { describe, expect, it } from 'vite-plus/test';
import { clientAs, newOrg } from '#/test/clients.ts';

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId);
  const site = await admin.websites.create({ name: 'Help', languages: ['en', 'mn'] });
  const topic = await admin.kbTopics.create({ websiteId: site.id, title: 'Getting started' });
  const basics = await admin.kbCategories.create({ topicId: topic.id, title: 'Basics' });

  return { orgId, admin, site, topic, basics };
};

describe('knowledge base topics and categories', () => {
  it('counts categories and articles per topic and keeps their order', async () => {
    const { admin, site, topic, basics } = await setup();
    const second = await admin.kbTopics.create({ websiteId: site.id, title: 'Billing' });

    await admin.kbCategories.create({ topicId: topic.id, title: 'Setup', parentId: basics.id });
    await admin.kbArticles.create({ websiteId: site.id, categoryId: basics.id, title: 'Hello' });

    expect(await admin.kbTopics.list({ websiteId: site.id })).toMatchObject([
      { id: topic.id, slug: 'getting-started', order: 0, categoryCount: 2, articleCount: 1 },
      { id: second.id, order: 1, categoryCount: 0, articleCount: 0 },
    ]);

    await admin.kbTopics.reorder({ websiteId: site.id, ids: [second.id, topic.id] });

    const reordered = await admin.kbTopics.list({ websiteId: site.id });

    expect(reordered.map((row) => row.id)).toEqual([second.id, topic.id]);
  });

  it('refuses a cycle and a parent from another topic', async () => {
    const { admin, site, topic, basics } = await setup();
    const child = await admin.kbCategories.create({
      topicId: topic.id,
      title: 'Child',
      parentId: basics.id,
    });
    const other = await admin.kbTopics.create({ websiteId: site.id, title: 'Other' });
    const foreign = await admin.kbCategories.create({ topicId: other.id, title: 'Foreign' });

    await expect(
      admin.kbCategories.update({ id: basics.id, parentId: child.id }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      admin.kbCategories.create({ topicId: topic.id, title: 'X', parentId: foreign.id }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('moves a category with its subtree and articles to another topic', async () => {
    const { admin, site, topic, basics } = await setup();
    const child = await admin.kbCategories.create({
      topicId: topic.id,
      title: 'Child',
      parentId: basics.id,
    });
    const article = await admin.kbArticles.create({
      websiteId: site.id,
      categoryId: child.id,
      title: 'Deep',
    });
    const other = await admin.kbTopics.create({ websiteId: site.id, title: 'Other' });

    await admin.kbCategories.update({ id: basics.id, topicId: other.id });

    expect(await admin.kbCategories.list({ topicId: other.id })).toMatchObject([
      { id: basics.id, parentId: null },
      { id: child.id, parentId: basics.id, articleCount: 1 },
    ]);
    expect((await admin.kbArticles.get({ id: article.id })).article.topicId).toBe(other.id);
  });

  it('refuses to delete a category that still holds articles or categories', async () => {
    const { admin, site, basics } = await setup();
    const article = await admin.kbArticles.create({
      websiteId: site.id,
      categoryId: basics.id,
      title: 'Kept',
    });

    await expect(admin.kbCategories.remove({ id: basics.id })).rejects.toMatchObject({
      status: 409,
      data: { articleCount: 1, categoryCount: 0 },
    });

    await admin.kbArticles.remove({ websiteId: site.id, ids: [article.id] });
    await expect(admin.kbCategories.remove({ id: basics.id })).resolves.toEqual({
      id: basics.id,
    });
  });

  it('deletes a topic with everything in it', async () => {
    const { admin, site, topic, basics } = await setup();

    await admin.kbArticles.create({ websiteId: site.id, categoryId: basics.id, title: 'Gone' });
    await admin.kbTopics.remove({ id: topic.id });

    expect(await admin.kbTopics.list({ websiteId: site.id })).toEqual([]);
    expect((await admin.kbArticles.list({ websiteId: site.id })).totalCount).toBe(0);
  });

  it('keeps translations of a topic', async () => {
    const { admin, site } = await setup();
    const topic = await admin.kbTopics.create({
      websiteId: site.id,
      title: 'Guides',
      translations: [{ language: 'mn', title: 'Заавар' }],
    });

    expect(await admin.kbTopics.get({ id: topic.id, language: 'mn' })).toMatchObject({
      topic: { title: 'Заавар', translated: true },
      translations: [{ language: 'mn', title: 'Заавар' }],
    });
  });
});

describe('knowledge base articles', () => {
  it('filters by category with the ones under it, status and search, and counts statuses', async () => {
    const { admin, site, topic, basics } = await setup();
    const child = await admin.kbCategories.create({
      topicId: topic.id,
      title: 'Child',
      parentId: basics.id,
    });

    await admin.kbArticles.create({
      websiteId: site.id,
      categoryId: basics.id,
      title: 'Install the app',
      status: 'published',
    });
    await admin.kbArticles.create({ websiteId: site.id, categoryId: child.id, title: 'Sign in' });
    await admin.kbArticles.create({
      websiteId: site.id,
      categoryId: child.id,
      title: 'Reset password',
      summary: 'When you forget it',
    });

    const all = await admin.kbArticles.list({ websiteId: site.id, categoryId: basics.id });

    expect(all).toMatchObject({
      totalCount: 3,
      statusCounts: { draft: 2, published: 1, scheduled: 0, archived: 0 },
    });
    expect(
      (await admin.kbArticles.list({ websiteId: site.id, categoryId: child.id })).totalCount,
    ).toBe(2);

    const drafts = await admin.kbArticles.list({ websiteId: site.id, status: 'draft' });

    expect(drafts.totalCount).toBe(2);
    expect(drafts.statusCounts.published).toBe(1);

    const found = await admin.kbArticles.list({ websiteId: site.id, search: 'forget' });

    expect(found.articles.map((row) => row.title)).toEqual(['Reset password']);
  });

  it('stamps publishing, schedules only into the future and publishes when due', async () => {
    const { admin, site, basics } = await setup();
    const article = await admin.kbArticles.create({
      websiteId: site.id,
      categoryId: basics.id,
      title: 'Soon',
    });

    await expect(
      admin.kbArticles.setStatus({
        websiteId: site.id,
        ids: [article.id],
        status: 'scheduled',
        scheduledAt: new Date(Date.now() - 1000),
      }),
    ).rejects.toMatchObject({ status: 400 });

    await admin.kbArticles.setStatus({
      websiteId: site.id,
      ids: [article.id],
      status: 'scheduled',
      scheduledAt: new Date(Date.now() + 300),
    });
    await new Promise((resolve) => setTimeout(resolve, 400));

    const { article: due } = await admin.kbArticles.get({ id: article.id });

    expect(due).toMatchObject({ status: 'published' });
    expect(due.publishedAt).not.toBeNull();

    const published = await admin.kbArticles.update({ id: article.id, status: 'archived' });

    expect(published.status).toBe('archived');
  });

  it('refuses a category from another website', async () => {
    const { admin, site } = await setup();
    const other = await admin.websites.create({ name: 'Other' });
    const topic = await admin.kbTopics.create({ websiteId: other.id, title: 'Elsewhere' });
    const category = await admin.kbCategories.create({ topicId: topic.id, title: 'There' });

    await expect(
      admin.kbArticles.create({ websiteId: site.id, categoryId: category.id, title: 'No' }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('needs the knowledge base permissions and stays in the organisation', async () => {
    const { orgId, site, basics } = await setup();
    const viewer = clientAs(orgId, { permissions: ['content.kb.view', 'content.language.all'] });
    const outsider = clientAs(orgId, {
      permissions: ['content.post.view', 'content.language.all'],
    });
    const stranger = clientAs(newOrg());

    await expect(viewer.kbTopics.list({ websiteId: site.id })).resolves.toHaveLength(1);
    await expect(
      viewer.kbArticles.create({ websiteId: site.id, categoryId: basics.id, title: 'No' }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(outsider.kbTopics.list({ websiteId: site.id })).rejects.toMatchObject({
      status: 403,
    });
    await expect(stranger.kbCategories.list({ topicId: basics.topicId })).rejects.toMatchObject({
      status: 404,
    });
  });
});
