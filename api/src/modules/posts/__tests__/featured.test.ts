import { describe, expect, it } from 'vite-plus/test';
import { clientAs, newOrg } from '#/test/clients.ts';

/** A website with posts A, B and C, where C and then A were featured. */
const setup = async () => {
  const admin = clientAs(newOrg(), { userId: 'admin' });
  const site = await admin.websites.create({ name: 'News' });

  const post = (title: string) =>
    admin.posts.create({ websiteId: site.id, title, status: 'published' });

  const a = await post('A');

  await post('B');

  const c = await post('C');

  await admin.posts.toggleFeatured({ id: c.id });
  await admin.posts.toggleFeatured({ id: a.id });

  /** The titles a list gives, in order. */
  const titles = async (filter: { featured?: boolean; sortDirection?: 'asc' | 'desc' }) =>
    (await admin.posts.list({ websiteId: site.id, sortField: 'featuredAt', ...filter })).posts.map(
      (item) => item.title,
    );

  return { admin, a, titles };
};

describe('featured posts', () => {
  it('list by when they were featured, latest first, and the rest after them', async () => {
    const { titles } = await setup();

    expect(await titles({ featured: true })).toEqual(['A', 'C']);
    expect(await titles({})).toEqual(['A', 'C', 'B']);
    expect(await titles({ sortDirection: 'asc' })).toEqual(['C', 'A', 'B']);
  });

  it('leave that order once unfeatured', async () => {
    const { admin, a, titles } = await setup();

    await admin.posts.toggleFeatured({ id: a.id });

    expect(await titles({ featured: true })).toEqual(['C']);
  });
});
