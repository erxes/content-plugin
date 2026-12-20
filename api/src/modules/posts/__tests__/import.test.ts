import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { ALL_PERMISSIONS, clientAs, eventsOf, jobsOf, newOrg } from '#/test/clients.ts';

const setup = async () => {
  const orgId = newOrg();
  const owner = clientAs(orgId, { userId: 'owner', role: 'owner' });
  const site = await owner.websites.create({ name: 'News', languages: ['en', 'mn'] });

  return { orgId, owner, site };
};

/** A post from 3.x on the website. Ids are unique across organisations, so each gets its own. */
const oldPost = (websiteId: string) => ({
  id: crypto.randomUUID(),
  websiteId,
  title: 'Шинэ мэдээ',
  slug: 'shine.medee',
  content: '<p>Old news</p>',
  status: 'published' as const,
  createdAt: '2021-03-04T05:06:07.000Z',
  updatedAt: '2022-01-02T03:04:05.000Z',
  publishedAt: '2021-03-05T00:00:00.000Z',
  viewCount: 42,
  reactionCounts: { like: 3 },
  authorName: 'Bat',
  translations: [{ language: 'mn', title: 'Шинэ' }],
});

describe('posts.import', () => {
  it('keeps the id, dates, slug, views and author, and sends nothing', async () => {
    const { orgId, owner, site } = await setup();
    const events = (await eventsOf(orgId)).length;
    const jobs = (await jobsOf(orgId)).length;
    const old = oldPost(site.id);

    const post = await owner.posts.import(old);

    expect(post).toMatchObject({
      id: old.id,
      created: true,
      number: 1,
      slug: 'shine.medee',
      status: 'published',
      viewCount: 42,
      reactionCounts: { like: 3 },
      // It takes the website's reactions.
      reactions: null,
      authorKind: 'member',
      authorId: null,
      authorName: 'Bat',
      excerpt: 'Old news',
      notifySubscribers: false,
    });
    expect(post.createdAt.toISOString()).toBe(old.createdAt);
    expect(post.updatedAt.toISOString()).toBe(old.updatedAt);
    expect(post.publishedAt?.toISOString()).toBe(old.publishedAt);
    expect(await eventsOf(orgId)).toHaveLength(events);
    expect(await jobsOf(orgId)).toHaveLength(jobs);

    const { translations } = await owner.posts.get({ id: post.id });

    expect(translations).toMatchObject([{ language: 'mn', title: 'Шинэ' }]);
  });

  it('returns the first copy when the same post comes again, changing nothing', async () => {
    const { owner, site } = await setup();
    const old = oldPost(site.id);
    const first = await owner.posts.import(old);
    const again = await owner.posts.import({ ...old, title: 'Changed', viewCount: 1 });

    expect(again).toEqual({ ...first, created: false });
    expect((await owner.posts.list({ websiteId: site.id })).totalCount).toBe(1);
  });

  it('refuses a slug another post on the website has, rather than changing it', async () => {
    const { owner, site } = await setup();
    const made = await owner.posts.create({ websiteId: site.id, title: 'Taken' });

    await expect(
      owner.posts.import({ ...oldPost(site.id), slug: made.slug }),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'Another post on this website has this slug',
    });
  });

  it('takes a member as the author and sets the date it went live when none is given', async () => {
    const { owner, site } = await setup();

    const post = await owner.posts.import({
      ...oldPost(site.id),
      publishedAt: undefined,
      authorId: 'member-1',
      authorName: null,
    });

    expect(post).toMatchObject({ authorKind: 'member', authorId: 'member-1', authorName: null });
    expect(post.publishedAt?.toISOString()).toBe(post.createdAt.toISOString());
  });

  it('is refused to anyone without the import permission, even with every other one', async () => {
    const { orgId, site } = await setup();

    const editor = clientAs(orgId, {
      permissions: ALL_PERMISSIONS.filter((action) => action !== PERMISSIONS.import),
    });

    await expect(editor.posts.import(oldPost(site.id))).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it("never reaches another organisation's post with the same id", async () => {
    const { owner, site } = await setup();
    const other = await setup();
    const old = oldPost(site.id);

    await owner.posts.import(old);

    await expect(
      other.owner.posts.import({ ...old, websiteId: other.site.id }),
    ).rejects.toMatchObject({ code: 'CONFLICT', message: 'A post with this id exists already' });
    await expect(other.owner.posts.get({ id: old.id })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });
});
