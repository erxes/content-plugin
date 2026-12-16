import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS as P } from '#/core.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

/** A website with Sports, and Regions with Darkhan below it, and a post in each and in none. */
const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin' });
  const site = await admin.websites.create({ name: 'News' });

  const category = (name: string, parentId?: string) =>
    admin.categories.create({ websiteId: site.id, name, parentId });

  const sports = await category('Sports');
  const regions = await category('Regions');
  const darkhan = await category('Darkhan', regions.id);

  const post = (title: string, categoryIds: string[]) =>
    admin.posts.create({ websiteId: site.id, title, categoryIds, status: 'published' });

  return {
    orgId,
    admin,
    site,
    sports,
    regions,
    darkhan,
    posts: {
      sports: await post('Final score', [sports.id]),
      darkhan: await post('Darkhan turnout', [darkhan.id]),
      none: await post('Uncategorized', []),
    },
  };
};

describe('category access', () => {
  it("limits a regional editor to their categories' posts, subcategories included", async () => {
    const { orgId, admin, site, regions, posts } = await setup();
    const editor = clientAs(orgId, { userId: 'regional' });

    await admin.categoryAccess.set({
      websiteId: site.id,
      userId: 'regional',
      categoryIds: [regions.id],
    });

    const listed = await editor.posts.list({ websiteId: site.id });
    const categories = await editor.categories.list({ websiteId: site.id });

    expect(listed.posts.map((post) => post.title)).toEqual(['Darkhan turnout']);
    expect(categories.categories.map((category) => category.name)).toEqual(['Darkhan', 'Regions']);
    await expect(editor.posts.get({ id: posts.sports.id })).rejects.toMatchObject({ status: 403 });
    await expect(editor.posts.get({ id: posts.none.id })).rejects.toMatchObject({ status: 403 });
    await expect(
      editor.posts.setStatus({ ids: [posts.sports.id], status: 'draft' }),
    ).rejects.toMatchObject({ status: 403 });

    const overview = await editor.overview.get({ websiteId: site.id });
    const reports = await editor.reports.get({ websiteId: site.id });

    expect(overview.published.current).toBe(1);
    // Most published first: Darkhan has the post, Regions none of its own.
    expect(reports.categories.map((row) => row.name)).toEqual(['Darkhan', 'Regions']);
    expect(reports.writers).toMatchObject([{ authorId: 'admin', published: 1 }]);

    await admin.categoryAccess.set({ websiteId: site.id, userId: 'regional', categoryIds: [] });

    await expect(admin.categoryAccess.list({ websiteId: site.id })).resolves.toEqual([]);
    await expect(editor.posts.list({ websiteId: site.id })).resolves.toMatchObject({
      totalCount: 3,
    });
  });

  it('lets a limited member put posts only in their categories, keeping the others on it', async () => {
    const { orgId, admin, site, sports, darkhan, posts } = await setup();
    const editor = clientAs(orgId, { userId: 'regional' });

    await admin.categoryAccess.set({
      websiteId: site.id,
      userId: 'regional',
      categoryIds: [darkhan.id],
    });

    await expect(
      editor.posts.create({ websiteId: site.id, title: 'Goal', categoryIds: [sports.id] }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      editor.posts.create({ websiteId: site.id, title: 'Nowhere' }),
    ).rejects.toMatchObject({ status: 400 });

    const own = await editor.posts.create({
      websiteId: site.id,
      title: 'Local news',
      categoryIds: [darkhan.id],
    });

    expect(own.categoryIds).toEqual([darkhan.id]);

    // The admin also files it under Sports, which the editor can't see: their save keeps it.
    await admin.posts.update({ id: posts.darkhan.id, categoryIds: [darkhan.id, sports.id] });

    const saved = await editor.posts.update({
      id: posts.darkhan.id,
      title: 'Darkhan turnout, updated',
      categoryIds: [darkhan.id],
    });

    expect(saved.categoryIds).toEqual([darkhan.id, sports.id]);
    await expect(
      editor.posts.update({ id: posts.darkhan.id, categoryIds: [] }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('limits a journalist to their own posts in their categories', async () => {
    const { orgId, admin, site, sports, darkhan } = await setup();

    const journalist = clientAs(orgId, {
      userId: 'journalist',
      permissions: [P.view, P.submit, P.edit, P.allLanguages],
    });

    await admin.categoryAccess.set({
      websiteId: site.id,
      userId: 'journalist',
      categoryIds: [darkhan.id],
    });

    const draft = await journalist.posts.create({
      websiteId: site.id,
      title: 'From the field',
      categoryIds: [darkhan.id],
    });

    await expect(
      journalist.posts.update({ id: draft.id, categoryIds: [darkhan.id, sports.id] }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(journalist.posts.list({ websiteId: site.id })).resolves.toMatchObject({
      posts: [{ id: draft.id }],
    });
    await expect(
      journalist.categoryAccess.set({ websiteId: site.id, userId: 'journalist', categoryIds: [] }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('keeps a member limited when their only category is deleted', async () => {
    const { orgId, admin, site, darkhan } = await setup();
    const editor = clientAs(orgId, { userId: 'regional' });

    await admin.categoryAccess.set({
      websiteId: site.id,
      userId: 'regional',
      categoryIds: [darkhan.id],
    });
    await admin.categories.remove({ id: darkhan.id });

    await expect(admin.categoryAccess.list({ websiteId: site.id })).resolves.toEqual([
      { userId: 'regional', categoryIds: [] },
    ]);
    await expect(editor.posts.list({ websiteId: site.id })).resolves.toMatchObject({
      totalCount: 0,
    });
  });

  it("refuses another website's category", async () => {
    const { admin, site } = await setup();
    const other = await admin.websites.create({ name: 'Other' });
    const elsewhere = await admin.categories.create({ websiteId: other.id, name: 'Elsewhere' });

    await expect(
      admin.categoryAccess.set({
        websiteId: site.id,
        userId: 'regional',
        categoryIds: [elsewhere.id],
      }),
    ).rejects.toMatchObject({ status: 400 });
  });
});
