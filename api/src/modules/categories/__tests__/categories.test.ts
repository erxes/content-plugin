import { describe, expect, it } from 'vite-plus/test';
import { clientAs, newOrg } from '#/test/clients.ts';

const setup = async () => {
  const admin = clientAs(newOrg());
  const site = await admin.websites.create({ name: 'Blog', languages: ['en'] });

  return { admin, site };
};

describe('categories and tags', () => {
  it('builds a tree and refuses a cycle', async () => {
    const { admin, site } = await setup();
    const news = await admin.categories.create({ websiteId: site.id, name: 'News' });

    const sport = await admin.categories.create({
      websiteId: site.id,
      name: 'Sport',
      parentId: news.id,
    });

    expect(sport).toMatchObject({ parentId: news.id, slug: 'sport' });
    await expect(
      admin.categories.update({ id: news.id, parentId: sport.id }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(admin.categories.update({ id: news.id, parentId: news.id })).rejects.toMatchObject(
      { status: 400 },
    );
  });

  it('refuses a parent from another website', async () => {
    const { admin, site } = await setup();
    const other = await admin.websites.create({ name: 'Other' });
    const foreign = await admin.categories.create({ websiteId: other.id, name: 'Elsewhere' });

    await expect(
      admin.categories.create({ websiteId: site.id, name: 'Here', parentId: foreign.id }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('nests tags as categories nest, and refuses a cycle or a foreign parent', async () => {
    const { admin, site } = await setup();
    const other = await admin.websites.create({ name: 'Other' });
    const places = await admin.tags.create({ websiteId: site.id, name: 'Places' });
    const city = await admin.tags.create({ websiteId: site.id, name: 'City', parentId: places.id });
    const foreign = await admin.tags.create({ websiteId: other.id, name: 'Elsewhere' });

    expect(city).toMatchObject({ parentId: places.id, slug: 'city' });
    await expect(admin.tags.update({ id: places.id, parentId: city.id })).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      admin.tags.create({ websiteId: site.id, name: 'Here', parentId: foreign.id }),
    ).rejects.toMatchObject({ status: 400 });

    // Deleting a parent moves the tags under it to the top level.
    await admin.tags.remove({ id: places.id });
    await expect(admin.tags.get({ id: city.id })).resolves.toMatchObject({
      tag: { parentId: null },
    });
  });

  it('takes a deleted category or tag off its posts', async () => {
    const { admin, site } = await setup();
    const category = await admin.categories.create({ websiteId: site.id, name: 'News' });
    const tag = await admin.tags.create({ websiteId: site.id, name: 'Hot' });

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Story',
      categoryIds: [category.id],
      tagIds: [tag.id],
    });

    await admin.categories.remove({ id: category.id });
    await admin.tags.remove({ id: tag.id });

    await expect(admin.posts.get({ id: post.id })).resolves.toMatchObject({
      post: { categoryIds: [], tagIds: [] },
    });
  });

  it('keeps slugs unique per website, not per organisation', async () => {
    const { admin, site } = await setup();
    const other = await admin.websites.create({ name: 'Other' });

    await expect(admin.tags.create({ websiteId: site.id, name: 'Hot' })).resolves.toMatchObject({
      slug: 'hot',
    });
    await expect(admin.tags.create({ websiteId: site.id, name: 'Hot' })).resolves.toMatchObject({
      slug: 'hot_2',
    });
    await expect(admin.tags.create({ websiteId: other.id, name: 'Hot' })).resolves.toMatchObject({
      slug: 'hot',
    });
  });

  it('counts the posts in each category, leaving out Trash', async () => {
    const { admin, site } = await setup();
    const news = await admin.categories.create({ websiteId: site.id, name: 'News' });
    const sport = await admin.categories.create({ websiteId: site.id, name: 'Sport' });
    await admin.categories.create({ websiteId: site.id, name: 'Empty' });

    const post = (title: string, categoryIds: string[], status?: 'published') =>
      admin.posts.create({ websiteId: site.id, title, categoryIds, status });

    await post('Budget', [news.id], 'published');
    await post('Draft', [news.id]);
    await post('Final', [news.id, sport.id], 'published');
    const binned = await post('Old', [sport.id], 'published');

    await admin.posts.remove({ id: binned.id });

    const { categories } = await admin.categories.list({ websiteId: site.id });
    const counts = Object.fromEntries(categories.map((c) => [c.name, c.postCount]));

    expect(counts).toEqual({ News: 3, Sport: 1, Empty: 0 });
  });
});
