import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS as P } from '#/core.ts';
import { settleSchedule } from '#/modules/posts/schedule.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

const MINUTE = 60_000;

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin' });
  const site = await admin.websites.create({ name: 'News', kind: 'news' });

  /** The website's events, oldest first, as `[kind, who, post title, details]`. */
  const log = async () =>
    (await admin.reports.get({ websiteId: site.id })).auditLog
      .toReversed()
      .map((event) => [event.kind, event.userId, event.postTitle, event.details]);

  return { orgId, admin, site, log };
};

describe("a post's events", () => {
  it('records each status, address and Trash change, by the member', async () => {
    const { admin, site, log } = await setup();

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Vote',
      status: 'published',
    });

    await admin.posts.update({ id: post.id, slug: 'budget-vote' });
    // A save that changes neither records nothing.
    await admin.posts.update({ id: post.id, title: 'Budget vote' });
    await admin.posts.setStatus({ ids: [post.id], status: 'archived' });
    await admin.posts.update({ id: post.id, status: 'draft' });

    const later = new Date(Date.now() + 60 * MINUTE);

    await admin.posts.update({ id: post.id, status: 'scheduled', scheduledAt: later });
    await admin.posts.duplicate({ id: post.id });
    await admin.posts.remove({ id: post.id });
    await admin.posts.restore({ ids: [post.id] });
    await admin.posts.remove({ id: post.id });
    await admin.posts.purge({ ids: [post.id] });

    expect(await log()).toEqual([
      ['created', 'admin', 'Vote', {}],
      ['published', 'admin', 'Vote', { from: 'draft' }],
      ['slug_changed', 'admin', 'Vote', { from: 'vote', to: 'budget-vote' }],
      ['archived', 'admin', 'Budget vote', { from: 'published' }],
      ['unpublished', 'admin', 'Budget vote', { from: 'archived' }],
      ['scheduled', 'admin', 'Budget vote', { from: 'draft', at: later.toISOString() }],
      ['created', 'admin', 'Budget vote (Copy)', {}],
      ['trashed', 'admin', 'Budget vote', {}],
      ['restored', 'admin', 'Budget vote', {}],
      ['trashed', 'admin', 'Budget vote', {}],
      ['deleted', 'admin', 'Budget vote', {}],
    ]);
  });

  it('records review requests, withdrawals and drafts sent back', async () => {
    const { orgId, admin, site, log } = await setup();

    const writer = clientAs(orgId, {
      userId: 'writer',
      permissions: [P.view, P.submit, P.edit, P.allLanguages],
    });

    const draft = await writer.posts.create({ websiteId: site.id, title: 'Draft' });

    await writer.reviews.request({ id: draft.id });
    await writer.reviews.withdraw({ id: draft.id });
    await writer.reviews.request({ id: draft.id });
    await admin.reviews.sendBack({ id: draft.id, note: 'Add a source' });

    expect(await log()).toEqual([
      ['created', 'writer', 'Draft', {}],
      ['review_requested', 'writer', 'Draft', {}],
      ['review_withdrawn', 'writer', 'Draft', {}],
      ['review_requested', 'writer', 'Draft', {}],
      ['sent_back', 'admin', 'Draft', { note: 'Add a source' }],
    ]);
  });

  it('lists an event written in the millisecond the report ends', async () => {
    const { admin, site } = await setup();

    await admin.posts.create({ websiteId: site.id, title: 'Now' });

    const [event] = (await admin.reports.get({ websiteId: site.id })).auditLog;

    // The table keeps microseconds; the API gives the time to the millisecond.
    const report = await admin.reports.get({ websiteId: site.id, to: event?.at ?? new Date(0) });

    expect(report.auditLog.map((entry) => entry.postTitle)).toEqual(['Now']);
  });

  it("records the schedule job's changes as no one's", async () => {
    const { orgId, admin, site, log } = await setup();
    const past = new Date(Date.now() - MINUTE);

    await admin.posts.create({
      websiteId: site.id,
      title: 'Due',
      status: 'scheduled',
      scheduledAt: past,
    });
    await admin.posts.create({
      websiteId: site.id,
      title: 'Old',
      status: 'published',
      archiveAt: past,
    });

    const trashed = await admin.posts.create({
      websiteId: site.id,
      title: 'Trashed',
      status: 'scheduled',
      scheduledAt: past,
    });

    await admin.posts.remove({ id: trashed.id });
    await settleSchedule(orgId);

    // A post in the Trash waits there: the job leaves it as it is.
    expect((await log()).slice(-2)).toEqual([
      ['published', null, 'Due', { from: 'scheduled' }],
      ['archived', null, 'Old', { from: 'published' }],
    ]);
    await admin.posts.restore({ ids: [trashed.id] });
    await expect(admin.posts.get({ id: trashed.id })).resolves.toMatchObject({
      post: { status: 'scheduled' },
    });
  });
});
