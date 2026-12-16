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

  it("moves a trashed category's posts to another, without doubling it", async () => {
    const { admin, site } = await setup();
    const websiteId = site.id;
    const old = await admin.categories.create({ websiteId, name: 'Old' });
    const next = await admin.categories.create({ websiteId, name: 'Next' });
    const only = await admin.posts.create({ websiteId, title: 'Only', categoryIds: [old.id] });

    const both = await admin.posts.create({
      websiteId,
      title: 'Both',
      categoryIds: [old.id, next.id],
    });

    await expect(admin.categories.remove({ id: old.id, postsTo: next.id })).resolves.toEqual({
      id: old.id,
    });

    await expect(admin.posts.get({ id: only.id })).resolves.toMatchObject({
      post: { categoryIds: [next.id] },
    });
    await expect(admin.posts.get({ id: both.id })).resolves.toMatchObject({
      post: { categoryIds: [next.id] },
    });

    // Restoring it does not take the posts back.
    await admin.trash.restore({ kind: 'category', ids: [old.id] });
    await expect(admin.posts.get({ id: only.id })).resolves.toMatchObject({
      post: { categoryIds: [next.id] },
    });
  });

  it('lifts the categories under a trashed one to its parent, or trashes them too', async () => {
    const { admin, site } = await setup();
    const websiteId = site.id;

    const create = (name: string, parentId?: string) =>
      admin.categories.create({ websiteId, name, parentId });

    const world = await create('World');
    const asia = await create('Asia', world.id);
    const japan = await create('Japan', asia.id);
    const tokyo = await create('Tokyo', japan.id);
    const story = await admin.posts.create({ websiteId, title: 'Story', categoryIds: [tokyo.id] });

    await admin.categories.remove({ id: asia.id });
    await expect(admin.categories.get({ id: japan.id })).resolves.toMatchObject({
      category: { parentId: world.id },
    });

    await admin.categories.remove({ id: japan.id, children: 'trash', postsTo: world.id });

    await expect(admin.categories.get({ id: tokyo.id })).rejects.toMatchObject({ status: 404 });
    await expect(admin.posts.get({ id: story.id })).resolves.toMatchObject({
      post: { categoryIds: [world.id] },
    });
    await expect(admin.trash.count({ websiteId })).resolves.toMatchObject({ category: 3 });
  });

  it('trashes many categories at once, all or none', async () => {
    const { admin, site } = await setup();
    const websiteId = site.id;
    const news = await admin.categories.create({ websiteId, name: 'News' });
    const local = await admin.categories.create({ websiteId, name: 'Local', parentId: news.id });
    const street = await admin.categories.create({ websiteId, name: 'Street', parentId: local.id });
    const sport = await admin.categories.create({ websiteId, name: 'Sport' });
    const post = await admin.posts.create({ websiteId, title: 'Match', categoryIds: [sport.id] });

    await expect(admin.categories.removeMany({ ids: [news.id, 'missing'] })).rejects.toMatchObject({
      status: 404,
    });

    // Local sits under News; Street, under both, moves up past them to the top level.
    await expect(
      admin.categories.removeMany({ ids: [news.id, local.id, sport.id] }),
    ).resolves.toEqual({ deletedCount: 3 });
    await expect(admin.categories.list({ websiteId })).resolves.toMatchObject({
      categories: [{ id: street.id, parentId: null }],
    });
    await expect(admin.posts.get({ id: post.id })).resolves.toMatchObject({
      post: { categoryIds: [] },
    });
  });

  it('refuses to move posts to a category that is going or is not on the website', async () => {
    const { admin, site } = await setup();
    const websiteId = site.id;
    const other = await admin.websites.create({ name: 'Other' });
    const foreign = await admin.categories.create({ websiteId: other.id, name: 'Elsewhere' });
    const parent = await admin.categories.create({ websiteId, name: 'Parent' });
    const child = await admin.categories.create({ websiteId, name: 'Child', parentId: parent.id });
    const binned = await admin.categories.create({ websiteId, name: 'Binned' });

    await admin.categories.remove({ id: binned.id });

    for (const postsTo of [foreign.id, binned.id, parent.id]) {
      await expect(admin.categories.remove({ id: parent.id, postsTo })).rejects.toMatchObject({
        status: 400,
      });
    }

    await expect(
      admin.categories.remove({ id: parent.id, children: 'trash', postsTo: child.id }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      admin.categories.removeMany({ ids: [parent.id, foreign.id] }),
    ).rejects.toMatchObject({ status: 400 });
    // Nothing went.
    await expect(admin.categories.list({ websiteId })).resolves.toMatchObject({ totalCount: 2 });

    const viewer = clientAs(newOrg(), { permissions: [] });

    await expect(viewer.categories.removeMany({ ids: [parent.id] })).rejects.toMatchObject({
      status: 403,
    });
  });
});
