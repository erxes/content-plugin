import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS as P } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { postViews, posts } from '#/db/schema/posts.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

/** Friday 1 May 2026 at 01:30 in Ulaanbaatar, still Thursday 30 April in UTC. */
const FRIDAY = new Date('2026-04-30T17:30:00Z');

const MONDAY = new Date('2026-05-11T04:00:00Z');

const ZONE = 'Asia/Ulaanbaatar';

const MAY = {
  from: new Date('2026-04-30T00:00:00Z'),
  to: new Date('2026-05-31T23:59:59.999Z'),
  timeZone: ZONE,
};

const titles = (page: { items: { title: string }[] }) => page.items.map((post) => post.title);

const setup = async () => {
  const orgId = newOrg();
  const owner = clientAs(orgId, { userId: 'owner', role: 'owner' });
  const site = await owner.websites.create({ name: 'News' });
  const politics = await owner.categories.create({ websiteId: site.id, name: 'Politics' });

  const journalist = clientAs(orgId, {
    userId: 'journalist',
    permissions: [P.view, P.publish, P.edit, P.allLanguages],
  });

  const friday = await journalist.posts.create({
    websiteId: site.id,
    title: 'Friday',
    status: 'published',
    categoryIds: [politics.id],
  });

  const monday = await owner.posts.create({
    websiteId: site.id,
    title: 'Monday',
    status: 'published',
  });

  await withOrg(orgId, async (tx) => {
    for (const [id, at] of [
      [friday.id, FRIDAY],
      [monday.id, MONDAY],
    ] as const) {
      await tx.update(posts).set({ createdAt: at, publishedAt: at }).where(eq(posts.id, id));
    }

    await tx.insert(postViews).values([
      { orgId, postId: friday.id, day: '2026-05-12', count: 5 },
      { orgId, postId: friday.id, day: '2026-05-20', count: 1 },
      { orgId, postId: monday.id, day: '2026-05-12', count: 2 },
    ]);
  });

  const input = { websiteId: site.id, ...MAY };

  return { owner, journalist, input, politics };
};

describe("the posts behind a report's chart", () => {
  it('lists as many posts as each bar of the activity chart counts', async () => {
    const { owner, input } = await setup();
    const { activity } = await owner.reports.get(input);

    for (const by of ['created', 'published'] as const) {
      for (const bar of activity.bars.filter((each) => each[by])) {
        const list = await owner.reports.posts.list({
          ...input,
          by,
          bar: bar.from,
          bucket: activity.bucket,
        });

        expect(list.totalCount).toBe(bar[by]);
      }
    }

    expect(activity.bars.filter((bar) => bar.published)).toHaveLength(2);
    // The week it went live in where the member is.
    expect(
      titles(
        await owner.reports.posts.list({
          ...input,
          by: 'published',
          bar: '2026-04-27',
          bucket: 'week',
        }),
      ),
    ).toEqual(['Friday']);
  });

  it("adds up to each views bar, the most read first, by the bar's own views", async () => {
    const { owner, input } = await setup();
    const { viewsSeries } = await owner.reports.get(input);

    for (const bar of viewsSeries.bars) {
      const { items } = await owner.reports.posts.list({
        ...input,
        by: 'viewed',
        bar: bar.from,
        bucket: viewsSeries.bucket,
      });

      expect(items.reduce((sum, post) => sum + post.views, 0)).toBe(bar.views);
    }

    const week = await owner.reports.posts.list({
      ...input,
      by: 'viewed',
      bar: '2026-05-11',
      bucket: 'week',
    });

    expect(week.items.map((post) => [post.title, post.views])).toEqual([
      ['Friday', 5],
      ['Monday', 2],
    ]);
  });

  it('counts a month to its last day', async () => {
    const { owner, input } = await setup();

    const months = await owner.reports.posts.list({
      ...input,
      by: 'viewed',
      bar: '2026-05-01',
      bucket: 'month',
    });

    expect(months.items.map((post) => post.views)).toEqual([6, 2]);
  });

  it("lists a heatmap cell's posts and a category's", async () => {
    const { owner, input, politics } = await setup();
    const { list } = owner.reports.posts;

    // 01:30 on Friday in the member's time zone.
    expect(titles(await list({ ...input, by: 'published', weekday: 5, hour: 1 }))).toEqual([
      'Friday',
    ]);
    expect(titles(await list({ ...input, by: 'published', weekday: 4, hour: 17 }))).toEqual([]);
    expect(titles(await list({ ...input, by: 'published', categoryId: politics.id }))).toEqual([
      'Friday',
    ]);
    expect(titles(await list({ ...input, by: 'published', categoryId: 'none' }))).toEqual([
      'Monday',
    ]);
  });

  it('pages, newest first', async () => {
    const { owner, input } = await setup();
    const first = await owner.reports.posts.list({ ...input, by: 'published', perPage: 1 });
    const next = await owner.reports.posts.list({ ...input, by: 'published', perPage: 1, page: 2 });

    expect([titles(first), titles(next)]).toEqual([['Monday'], ['Friday']]);
    expect([first.totalCount, next.totalCount]).toEqual([2, 2]);
  });

  it("opens a writer's own posts only, and nothing across organisations", async () => {
    const { journalist, input } = await setup();
    const { list } = journalist.reports.posts;

    expect(titles(await list({ ...input, by: 'published', authorId: 'journalist' }))).toEqual([
      'Friday',
    ]);
    await expect(list({ ...input, by: 'published', authorId: 'owner' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(list({ ...input, by: 'published' })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    const stranger = clientAs(newOrg(), { userId: 'stranger', role: 'owner' });

    await expect(stranger.reports.posts.list({ ...input, by: 'published' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('refuses a bar without its bucket', async () => {
    const { owner, input } = await setup();

    await expect(
      owner.reports.posts.list({ ...input, by: 'published', bar: '2026-05-11' }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it("counts a category's writers and who edited in it, and not writing a post as editing it", async () => {
    const { owner, input, politics } = await setup();

    const [friday] = (
      await owner.reports.posts.list({ ...input, by: 'published', categoryId: politics.id })
    ).items;

    await owner.posts.update({ id: friday?.id ?? '', title: 'Friday, edited' });
    await owner.posts.update({ id: friday?.id ?? '', title: 'Friday, edited twice' });

    // Edits are timed as they are saved: today.
    const sinceMay = { websiteId: input.websiteId, from: input.from, timeZone: ZONE };
    const { writers } = await owner.reports.get({ ...sinceMay, categoryId: politics.id });

    expect(writers.map((row) => [row.authorId, row.created, row.edited, row.published])).toEqual([
      ['journalist', 1, 0, 1],
      ['owner', 0, 1, 0],
    ]);

    const outside = await owner.reports.get({ ...sinceMay, categoryId: 'none' });

    expect(outside.writers.map((row) => [row.authorId, row.created, row.edited])).toEqual([
      ['owner', 1, 0],
    ]);
  });

  it("reports on one category's posts alone, or a writer's in it", async () => {
    const { owner, journalist, input, politics } = await setup();
    const inPolitics = { ...input, categoryId: politics.id };
    const report = await owner.reports.get(inPolitics);

    expect(report.summary).toMatchObject({ created: 1, published: 1, views: 6, deleted: null });
    expect(report.topPosts.map((post) => post.title)).toEqual(['Friday']);
    expect(report.statuses.filter((row) => row.posts)).toEqual([{ status: 'published', posts: 1 }]);

    const theirs = await journalist.reports.writers.get({ ...inPolitics, authorId: 'journalist' });

    expect(theirs.summary).toMatchObject({ created: 1, published: 1, views: 6 });

    const none = await journalist.reports.writers.get({
      ...input,
      categoryId: 'none',
      authorId: 'journalist',
    });

    expect(none.summary).toMatchObject({ created: 0, published: 0, views: 0 });
    await expect(journalist.reports.get(inPolitics)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it("counts and logs only the category's posts moved to the Trash", async () => {
    const { owner, input, politics } = await setup();
    const now = { websiteId: input.websiteId, timeZone: ZONE };
    const { items } = await owner.reports.posts.list({ ...now, by: 'published' });

    for (const post of items) await owner.posts.remove({ id: post.id });

    const { summary, auditLog } = await owner.reports.get({ ...now, categoryId: politics.id });

    expect(summary.trashed).toBe(1);
    expect(new Set(auditLog.map((entry) => entry.postTitle))).toEqual(new Set(['Friday']));
  });
});
