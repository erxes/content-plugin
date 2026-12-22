import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS as P } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { posts } from '#/db/schema/posts.ts';
import { clientAs, newOrg } from '#/test/clients.ts';
import { countView } from '../../posts/views.ts';

const DAY = 24 * 60 * 60 * 1000;

const ZONE = 'Asia/Ulaanbaatar';

/** The weekday (1 Monday to 7 Sunday) and hour a moment falls on in `ZONE`. */
const wallClock = (at: Date) => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: ZONE,
    weekday: 'short',
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(at);

  const part = (type: string) => parts.find((each) => each.type === type)?.value ?? '';

  return {
    weekday: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(part('weekday')) + 1,
    hour: Number(part('hour')),
  };
};

const setup = async () => {
  const orgId = newOrg();
  const owner = clientAs(orgId, { userId: 'owner', role: 'owner' });
  const site = await owner.websites.create({ name: 'News' });

  const journalist = clientAs(orgId, {
    userId: 'journalist',
    permissions: [P.view, P.publish, P.edit, P.allLanguages],
  });

  const live = await journalist.posts.create({
    websiteId: site.id,
    title: 'Live',
    status: 'published',
    content: '<p>Five words in this post</p>',
  });

  await journalist.posts.create({ websiteId: site.id, title: 'Open', status: 'draft' });

  const own = await owner.posts.create({
    websiteId: site.id,
    title: 'Own',
    status: 'published',
    content: '<p>One two three</p>',
  });

  const next = new Date(Date.now() + 3 * DAY);

  await owner.posts.create({
    websiteId: site.id,
    title: 'Later',
    status: 'scheduled',
    scheduledAt: next,
  });

  await withOrg(orgId, async (tx) => {
    for (const id of [live.id, live.id, own.id]) await countView(tx, { id, orgId });
  });

  return { orgId, owner, site, journalist, live, own, next };
};

const week = () => ({ from: new Date(Date.now() - 6 * DAY), timeZone: ZONE });

describe('report figures', () => {
  it('sums up the range against the one before, and counts by status, day and hour', async () => {
    const { owner, site, live, own, next } = await setup();
    const report = await owner.reports.get({ websiteId: site.id, ...week() });

    expect(report.summary).toMatchObject({
      created: 4,
      published: 2,
      views: 3,
      hoursToPublish: 0,
      drafts: 1,
      staleDrafts: 0,
      scheduled: 1,
      nextScheduledAt: next,
      previous: { created: 0, published: 0, views: 0, hoursToPublish: null },
    });
    expect(report.statuses).toEqual([
      { status: 'draft', posts: 1 },
      { status: 'published', posts: 2 },
      { status: 'scheduled', posts: 1 },
      { status: 'archived', posts: 0 },
    ]);
    expect(report.activity.bucket).toBe('day');
    expect(report.activity.bars.reduce((sum, bar) => sum + bar.created, 0)).toBe(4);
    expect(report.activity.bars.at(-1)).toMatchObject({ created: 4, published: 2 });
    expect(report.heatmap).toEqual([{ ...wallClock(live.publishedAt ?? new Date()), posts: 2 }]);
    expect(report.topPosts.map((post) => [post.id, post.views, post.trend.at(-1)])).toEqual([
      [live.id, 2, 2],
      [own.id, 1, 1],
    ]);
    // A day for each of the week's seven.
    expect(report.topPosts[0]?.trend).toHaveLength(7);
    expect(report.writers.map((row) => [row.authorId, row.averageWords])).toEqual([
      ['journalist', 5],
      ['owner', 3],
    ]);
    // All time has no range before it.
    expect((await owner.reports.get({ websiteId: site.id })).summary.previous).toBeNull();
  });

  it("gives a writer their own report against the writers' average", async () => {
    const { owner, site, journalist, live } = await setup();

    const mine = await journalist.reports.writers.get({
      websiteId: site.id,
      authorId: 'journalist',
      ...week(),
    });

    expect(mine.summary).toMatchObject({ created: 2, published: 1, views: 2, drafts: 1 });
    expect(mine).toMatchObject({
      rank: 1,
      writers: 2,
      desk: { published: 1, views: 1.5, averageWords: 4 },
    });
    expect(mine.quality).toEqual({
      theirs: { published: 1, noThumbnail: 1, noExcerpt: 0, noCategory: 1, averageWords: 5 },
      desk: { published: 1, noThumbnail: 1, noExcerpt: 0, noCategory: 1, averageWords: 4 },
    });
    expect(mine.history).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'published', postId: live.id }),
        expect.objectContaining({ kind: 'saved', postId: live.id }),
      ]),
    );
    expect(mine.openDrafts.map((draft) => draft.title)).toEqual(['Open']);
    expect(mine.topPosts.map((post) => post.id)).toEqual([live.id]);

    await expect(
      journalist.reports.writers.get({ websiteId: site.id, authorId: 'owner', ...week() }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      owner.reports.writers.get({ websiteId: site.id, authorId: 'journalist', ...week() }),
    ).resolves.toMatchObject({ rank: 1 });
  });

  it('starts all time at the first post to go live, an imported one before any was written', async () => {
    const { owner, site } = await setup();
    const publishedAt = new Date(Date.now() - 400 * DAY);

    await owner.posts.create({
      websiteId: site.id,
      title: 'Archive',
      status: 'published',
      publishedAt,
    });

    const all = await owner.reports.get({ websiteId: site.id, timeZone: ZONE });
    const published = all.activity.bars.reduce((sum, bar) => sum + bar.published, 0);

    expect(all.summary.published).toBe(3);
    expect(published).toBe(3);
    expect(all.activity.bars[0]?.published).toBe(1);
  });

  it("starts all time's views at the first post, not when views stop being kept", async () => {
    const { owner, site } = await setup();
    const all = await owner.reports.get({ websiteId: site.id, timeZone: ZONE });

    expect(all.viewsSeries.bars).toEqual([
      { from: new Date().toISOString().slice(0, 10), views: 3 },
    ]);
  });

  it("measures a writer against members only, not the website's own posts", async () => {
    const { orgId, owner, site, journalist } = await setup();

    const byWebsite = await owner.posts.create({
      websiteId: site.id,
      title: 'From the website',
      status: 'published',
    });

    await withOrg(orgId, (tx) =>
      tx
        .update(posts)
        .set({ authorKind: 'website', authorId: null })
        .where(eq(posts.id, byWebsite.id)),
    );

    const mine = await journalist.reports.writers.get({
      websiteId: site.id,
      authorId: 'journalist',
      ...week(),
    });

    const website = await owner.reports.get({ websiteId: site.id, ...week() });

    expect(mine).toMatchObject({ rank: 1, writers: 2, desk: { published: 1 } });
    expect(website.writers.map((row) => row.authorKind)).toContain('website');
  });

  it('leaves a member whose only post is in the Trash out of the writers averaged', async () => {
    const { orgId, owner, site } = await setup();

    const before = await owner.reports.writers.get({
      websiteId: site.id,
      authorId: 'owner',
      ...week(),
    });

    const reporter = clientAs(orgId, {
      userId: 'reporter',
      permissions: [P.view, P.edit, P.submit, P.allLanguages],
    });

    const binned = await reporter.posts.create({ websiteId: site.id, title: 'Binned' });

    await owner.posts.remove({ id: binned.id });

    const after = await owner.reports.writers.get({
      websiteId: site.id,
      authorId: 'owner',
      ...week(),
    });

    const listed = await owner.reports.get({ websiteId: site.id, ...week() });

    // The reporter shows on the leaderboard for the post they trashed, but is no writer to average.
    expect(listed.writers).toContainEqual(
      expect.objectContaining({ authorId: 'reporter', trashed: 1 }),
    );
    expect(after.writers).toBe(before.writers);
    expect(after.desk).toEqual(before.desk);
  });
});
