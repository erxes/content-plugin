import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS as P } from '#/core.ts';
import { clientAs, eventsOf, newOrg } from '#/test/clients.ts';

/** A website with Sports and Regions and two tags; one post in Sports, one in Sports and Hot. */
const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin' });
  const site = await admin.websites.create({ name: 'News', languages: ['en'] });
  const sports = await admin.categories.create({ websiteId: site.id, name: 'Sports' });
  const regions = await admin.categories.create({ websiteId: site.id, name: 'Regions' });
  const hot = await admin.tags.create({ websiteId: site.id, name: 'Hot' });
  const local = await admin.tags.create({ websiteId: site.id, name: 'Local' });

  const first = await admin.posts.create({
    websiteId: site.id,
    title: 'Final score',
    categoryIds: [sports.id],
  });

  const second = await admin.posts.create({
    websiteId: site.id,
    title: 'Transfer news',
    categoryIds: [sports.id],
    tagIds: [hot.id],
  });

  const termsOf = async (id: string) => {
    const { post } = await admin.posts.get({ id });

    return { categoryIds: post.categoryIds.toSorted(), tagIds: post.tagIds.toSorted() };
  };

  return { orgId, admin, site, sports, regions, hot, local, first, second, termsOf };
};

describe('posts.changeTerms', () => {
  it("adds and removes terms on every post, keeping each post's others, and records it", async () => {
    const { orgId, admin, sports, regions, hot, local, first, second, termsOf } = await setup();
    const ids = [first.id, second.id];

    const result = await admin.posts.changeTerms({
      ids,
      addCategoryIds: [regions.id],
      removeCategoryIds: [sports.id],
      addTagIds: [local.id],
    });

    expect(result.ids.toSorted()).toEqual(ids.toSorted());
    expect(await termsOf(first.id)).toEqual({ categoryIds: [regions.id], tagIds: [local.id] });
    expect(await termsOf(second.id)).toEqual({
      categoryIds: [regions.id],
      tagIds: [hot.id, local.id].toSorted(),
    });

    const changes = (await eventsOf(orgId)).filter(
      (event) => event.type === 'content.post.changed' && ids.includes(event.entityId ?? ''),
    );

    expect(changes.length).toBeGreaterThanOrEqual(2);
  });

  it("refuses another website's terms, an empty change, and another organisation's posts", async () => {
    const { admin, hot, first } = await setup();
    const other = await admin.websites.create({ name: 'Other' });
    const elsewhere = await admin.categories.create({ websiteId: other.id, name: 'Elsewhere' });
    const ids = [first.id];

    await expect(
      admin.posts.changeTerms({ ids, addCategoryIds: [elsewhere.id] }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(admin.posts.changeTerms({ ids })).rejects.toMatchObject({ status: 400 });
    await expect(
      clientAs(newOrg()).posts.changeTerms({ ids, addTagIds: [hot.id] }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('needs edit or approve', async () => {
    const { orgId, hot, first } = await setup();

    const writer = clientAs(orgId, {
      permissions: [P.view, P.publish, P.allAuthors, P.allLanguages],
    });

    await expect(
      writer.posts.changeTerms({ ids: [first.id], addTagIds: [hot.id] }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('refuses posts another member is editing', async () => {
    const { orgId, hot, first, second } = await setup();

    await clientAs(orgId, { userId: 'bob' }).locks.lock({ objectType: 'post', objectId: first.id });

    await expect(
      clientAs(orgId, { userId: 'ann' }).posts.changeTerms({
        ids: [first.id, second.id],
        addTagIds: [hot.id],
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('lets a limited member add only their categories and keeps the others', async () => {
    const { orgId, admin, site, sports, regions, first, second, termsOf } = await setup();
    const weather = await admin.categories.create({ websiteId: site.id, name: 'Weather' });
    const politics = await admin.categories.create({ websiteId: site.id, name: 'Politics' });
    const both = await admin.posts.update({ id: first.id, categoryIds: [sports.id, regions.id] });
    const editor = clientAs(orgId, { userId: 'regional' });

    await admin.categoryAccess.set({
      websiteId: site.id,
      userId: 'regional',
      categoryIds: [regions.id, weather.id],
    });

    // The other post, in Sports alone, is outside their categories.
    await expect(
      editor.posts.changeTerms({ ids: [both.id, second.id], addCategoryIds: [weather.id] }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      editor.posts.changeTerms({ ids: [both.id], addCategoryIds: [politics.id] }),
    ).rejects.toMatchObject({ status: 403 });
    // Nor can they take the post out of all of theirs.
    await expect(
      editor.posts.changeTerms({ ids: [both.id], removeCategoryIds: [regions.id] }),
    ).rejects.toMatchObject({ status: 400 });

    await editor.posts.changeTerms({
      ids: [both.id],
      addCategoryIds: [weather.id],
      removeCategoryIds: [regions.id, sports.id],
    });

    expect((await termsOf(both.id)).categoryIds).toEqual([sports.id, weather.id].toSorted());
  });
});
