import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS as P } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { clientAs, newOrg } from '#/test/clients.ts';
import { countView } from '../../posts/views.ts';

const DAY = 24 * 60 * 60 * 1000;

const image = { url: '/core/v1/files/f1/download', name: 'a.webp', type: 'image/webp', size: 9 };

const setup = async () => {
  const orgId = newOrg();
  const owner = clientAs(orgId, { userId: 'owner', role: 'owner' });
  const site = await owner.websites.create({ name: 'News', languages: ['en', 'mn'] });

  const journalist = clientAs(orgId, {
    userId: 'journalist',
    permissions: [P.view, P.publish, P.edit, P.allLanguages],
  });

  return { orgId, owner, site, journalist };
};

describe('reports', () => {
  it("counts each writer's and category's posts and views over the range", async () => {
    const { orgId, owner, site, journalist } = await setup();
    const politics = await owner.categories.create({ websiteId: site.id, name: 'Politics' });
    const sport = await owner.categories.create({ websiteId: site.id, name: 'Sport' });

    const read = await journalist.posts.create({
      websiteId: site.id,
      title: 'Read',
      categoryIds: [politics.id],
    });

    await journalist.posts.create({
      websiteId: site.id,
      title: 'Quiet',
      categoryIds: [politics.id],
    });
    await journalist.posts.create({ websiteId: site.id, title: 'Later', status: 'draft' });

    const own = await owner.posts.create({ websiteId: site.id, title: 'Own', status: 'published' });

    await withOrg(orgId, async (tx) => {
      for (const id of [read.id, read.id, read.id, own.id]) await countView(tx, { id, orgId });
    });

    const week = await owner.reports.get({
      websiteId: site.id,
      from: new Date(Date.now() - 7 * DAY),
    });

    expect(week.viewsSince).toBeNull();
    expect(week.writers).toEqual([
      {
        authorKind: 'member',
        authorId: 'journalist',
        authorName: null,
        created: 3,
        published: 2,
        drafts: 1,
        views: 3,
        averageWords: 0,
        topPost: { id: read.id, title: 'Read', views: 3 },
      },
      {
        authorKind: 'member',
        authorId: 'owner',
        authorName: null,
        created: 1,
        published: 1,
        drafts: 0,
        views: 1,
        averageWords: 0,
        topPost: { id: own.id, title: 'Own', views: 1 },
      },
    ]);
    expect(week.categories).toEqual([
      { id: politics.id, name: 'Politics', published: 2, views: 3 },
      { id: null, name: null, published: 1, views: 1 },
      { id: sport.id, name: 'Sport', published: 0, views: 0 },
    ]);

    // Nothing went live or was read in a range that ended before the posts were written.
    const before = await owner.reports.get({
      websiteId: site.id,
      from: new Date(Date.now() - 30 * DAY),
      to: new Date(Date.now() - 20 * DAY),
    });

    expect(before.writers).toEqual([
      expect.objectContaining({ authorId: 'journalist', drafts: 1 }),
    ]);
    expect(before.categories.every((row) => row.published === 0 && row.views === 0)).toBe(true);
  });

  it('counts a post in each of its categories once, and leaves out posts outside the range', async () => {
    const { orgId, owner, site } = await setup();
    const politics = await owner.categories.create({ websiteId: site.id, name: 'Politics' });
    const economy = await owner.categories.create({ websiteId: site.id, name: 'Economy' });

    const both = await owner.posts.create({
      websiteId: site.id,
      title: 'Both',
      status: 'published',
      categoryIds: [politics.id, economy.id, politics.id],
    });

    await owner.posts.create({
      websiteId: site.id,
      title: 'Unread draft',
      status: 'draft',
      categoryIds: [economy.id],
    });

    await withOrg(orgId, async (tx) => {
      for (const id of [both.id, both.id]) await countView(tx, { id, orgId });
    });

    const week = await owner.reports.get({
      websiteId: site.id,
      from: new Date(Date.now() - 7 * DAY),
    });

    // Tied rows come in no set order.
    expect(week.categories.toSorted((a, b) => (a.name ?? '').localeCompare(b.name ?? ''))).toEqual([
      { id: economy.id, name: 'Economy', published: 1, views: 2 },
      { id: politics.id, name: 'Politics', published: 1, views: 2 },
    ]);
  });

  it('lists the published posts missing something, newest first', async () => {
    const { owner, site } = await setup();
    const news = await owner.categories.create({ websiteId: site.id, name: 'News' });

    await owner.posts.create({
      websiteId: site.id,
      title: 'Complete',
      status: 'published',
      categoryIds: [news.id],
      content: '<p>Body</p>',
      thumbnail: image,
      seoDescription: 'About it',
      translations: [{ language: 'mn', title: 'Бүрэн' }],
    });

    const bare = await owner.posts.create({
      websiteId: site.id,
      title: 'Bare',
      status: 'published',
    });

    await owner.posts.create({ websiteId: site.id, title: 'Unfinished', status: 'draft' });

    // Described by its excerpt, which the website shows when it has no SEO description.
    await owner.posts.create({
      websiteId: site.id,
      title: 'Summed up',
      status: 'published',
      categoryIds: [news.id],
      excerpt: 'In short',
      thumbnail: image,
      translations: [{ language: 'mn', title: 'Товч' }],
    });

    const slot = new Date(Date.now() + 2 * DAY);

    for (const title of ['Morning one', 'Morning two']) {
      await owner.posts.create({
        websiteId: site.id,
        title,
        status: 'scheduled',
        scheduledAt: slot,
      });
    }

    const { health } = await owner.reports.get({ websiteId: site.id });

    expect(health.counts).toEqual({
      thumbnail: 1,
      category: 1,
      excerpt: 1,
      seoDescription: 1,
      author: 0,
      translations: [{ language: 'mn', posts: 1 }],
      sameSlot: 2,
    });
    expect(health.posts).toEqual([
      {
        id: bare.id,
        title: 'Bare',
        publishedAt: bare.publishedAt,
        gaps: ['thumbnail', 'category', 'excerpt', 'seoDescription'],
        untranslated: ['mn'],
      },
    ]);
  });

  it('is for members given reports, apart from seeing everyone’s posts', async () => {
    const { orgId, site, journalist } = await setup();

    await journalist.posts.create({ websiteId: site.id, title: 'Theirs', status: 'published' });

    // Reports alone: everyone's figures, read only, and any writer's report.
    const reader = clientAs(orgId, { userId: 'reader', permissions: [P.view, P.reports] });
    // Everyone's posts alone: no reports but their own.
    const editor = clientAs(orgId, { userId: 'editor', permissions: [P.view, P.allAuthors] });

    const report = await reader.reports.get({ websiteId: site.id });

    expect(report.summary.published).toBe(1);
    expect(report.writers.map((row) => row.authorId)).toEqual(['journalist']);
    await expect(reader.reports.audit.list({ websiteId: site.id })).resolves.toMatchObject({
      totalCount: 2,
    });
    await expect(
      reader.reports.writers.get({ websiteId: site.id, authorId: 'journalist' }),
    ).resolves.toMatchObject({ summary: { published: 1 } });

    for (const member of [journalist, editor]) {
      await expect(member.reports.get({ websiteId: site.id })).rejects.toMatchObject({
        status: 403,
      });
      await expect(member.reports.audit.list({ websiteId: site.id })).rejects.toMatchObject({
        status: 403,
      });
    }

    await expect(
      editor.reports.writers.get({ websiteId: site.id, authorId: 'journalist' }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      editor.reports.writers.get({ websiteId: site.id, authorId: 'editor' }),
    ).resolves.toMatchObject({ rank: null });
  });
});
