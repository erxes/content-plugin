import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS as P } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { postEvents } from '#/db/schema/post-events.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

const HOUR = 60 * 60 * 1000;

const setup = async () => {
  const orgId = newOrg();
  const owner = clientAs(orgId, { userId: 'owner', role: 'owner' });
  const site = await owner.websites.create({ name: 'News' });

  const journalist = clientAs(orgId, {
    userId: 'journalist',
    permissions: [P.view, P.publish, P.edit, P.delete, P.allLanguages],
  });

  const publish = (title: string) =>
    owner.posts.create({ websiteId: site.id, title, status: 'published' });

  return { orgId, owner, site, journalist, publish };
};

/** The hour around now, so the hour before it is the range to compare with. */
const thisHour = () => ({
  from: new Date(Date.now() - HOUR / 2),
  to: new Date(Date.now() + HOUR / 2),
});

describe('the Trash in the reports', () => {
  it('counts what went to the Trash, came back and was deleted, against the range before', async () => {
    const { orgId, owner, site, publish } = await setup();
    const kept = await publish('Kept');
    const gone = await publish('Gone');
    const waiting = await publish('Waiting');
    const earlier = await publish('Earlier');

    // One at a time, so the log has them in this order.
    await owner.posts.remove({ id: kept.id });
    await owner.posts.remove({ id: gone.id });
    await owner.posts.remove({ id: waiting.id });
    await owner.posts.remove({ id: earlier.id });
    await owner.posts.restore({ ids: [kept.id] });
    await owner.posts.restore({ ids: [earlier.id] });
    await owner.posts.purge({ ids: [gone.id] });

    // One of the moves to the Trash happened in the hour before.
    await withOrg(orgId, (tx) =>
      tx
        .update(postEvents)
        .set({ at: new Date(Date.now() - HOUR) })
        .where(eq(postEvents.postId, earlier.id)),
    );

    const report = await owner.reports.get({ websiteId: site.id, ...thisHour() });

    expect(report.summary).toMatchObject({
      trashed: 3,
      restored: 1,
      deleted: 1,
      previous: { trashed: 1, restored: 1, deleted: 0 },
    });
    // Posts in the Trash or deleted count in no other figure.
    expect(report.summary).toMatchObject({ created: 2, published: 2 });
    expect(report.statuses).toContainEqual({ status: 'published', posts: 2 });

    expect(report.auditLog.map((event) => [event.kind, event.postTitle, event.userId])).toEqual([
      ['deleted', 'Gone', 'owner'],
      ['restored', 'Kept', 'owner'],
      ['trashed', 'Waiting', 'owner'],
      ['trashed', 'Gone', 'owner'],
      ['trashed', 'Kept', 'owner'],
      ['published', 'Waiting', 'owner'],
      ['created', 'Waiting', 'owner'],
      ['published', 'Gone', 'owner'],
      ['created', 'Gone', 'owner'],
      ['published', 'Kept', 'owner'],
      ['created', 'Kept', 'owner'],
    ]);

    // All time has every event and nothing to compare with.
    await expect(owner.reports.get({ websiteId: site.id })).resolves.toMatchObject({
      summary: { trashed: 4, restored: 2, deleted: 1, previous: null },
    });
  });

  it('shows a writer what they did to posts, and counts only their moves', async () => {
    const { owner, site, journalist } = await setup();
    // With `publish` alone a post goes live as it is written.
    const mine = await journalist.posts.create({ websiteId: site.id, title: 'Mine' });
    const theirs = await owner.posts.create({ websiteId: site.id, title: 'Theirs' });

    await journalist.posts.remove({ id: mine.id });
    await owner.posts.remove({ id: theirs.id });

    const report = await journalist.reports.writers.get({
      websiteId: site.id,
      authorId: 'journalist',
      ...thisHour(),
    });

    expect(report.summary).toMatchObject({ trashed: 1, restored: 0, deleted: 0 });
    expect(report.history.map((entry) => [entry.kind, entry.title])).toEqual(
      expect.arrayContaining([
        ['trashed', 'Mine'],
        ['published', 'Mine'],
        ['created', 'Mine'],
      ]),
    );
    expect(report.history.some((entry) => entry.title === 'Theirs')).toBe(false);
  });

  it('pages through the whole log for members who see everyone, newest first', async () => {
    const { site, owner, journalist, publish } = await setup();

    for (const title of ['One', 'Two', 'Three']) await publish(title);

    // Each post is written, then goes live: six events, on two pages of four.
    const first = await owner.reports.audit.list({ websiteId: site.id, perPage: 4 });
    const second = await owner.reports.audit.list({ websiteId: site.id, perPage: 4, page: 2 });
    const all = [...first.items, ...second.items];

    expect(first.totalCount).toBe(6);
    expect([first.items.length, second.items.length]).toEqual([4, 2]);
    expect(all.map((entry) => entry.at.getTime())).toEqual(
      all.map((entry) => entry.at.getTime()).toSorted((a, b) => b - a),
    );
    expect(new Set(all.map((entry) => entry.postTitle))).toEqual(new Set(['One', 'Two', 'Three']));
    await expect(journalist.reports.audit.list({ websiteId: site.id })).rejects.toMatchObject({
      status: 403,
    });
  });
});
