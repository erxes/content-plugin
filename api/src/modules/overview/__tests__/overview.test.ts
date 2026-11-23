import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS as P } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { clientAs, newOrg } from '#/test/clients.ts';
import { countView } from '../../posts/views.ts';

const DAY = 24 * 60 * 60 * 1000;

const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId);
  const site = await admin.websites.create({ name: 'Blog', languages: ['en', 'mn'] });

  return { orgId, admin, site };
};

describe('overview', () => {
  it('counts what went live and was read, what waits, and what comes up', async () => {
    const { orgId, admin, site } = await setup();

    const live = await admin.posts.create({
      websiteId: site.id,
      title: 'Live',
      status: 'published',
    });

    await admin.posts.create({ websiteId: site.id, title: 'Draft', status: 'draft' });
    await admin.pages.create({ websiteId: site.id, name: 'About' });

    const soon = await admin.posts.create({
      websiteId: site.id,
      title: 'Soon',
      status: 'scheduled',
      scheduledAt: new Date(Date.now() + 2 * DAY),
    });

    await withOrg(orgId, async (tx) => {
      await countView(tx, { id: live.id, orgId });
      await countView(tx, { id: live.id, orgId });
    });

    const week = await admin.overview.get({ websiteId: site.id, from: daysAgo(7) });

    expect(week).toMatchObject({
      published: { current: 1, previous: 0 },
      views: { current: 2, previous: 0, since: null },
      viewsSeries: { bucket: 'day' },
      mostViewed: [{ id: live.id, views: 2 }],
      attention: { drafts: 1, draftPages: 1, untranslated: [{ language: 'mn', posts: 1 }] },
      upcoming: [{ id: soon.id, event: 'publish' }],
    });
    expect(week.viewsSeries.bars).toHaveLength(8);
    expect(week.viewsSeries.bars.at(-1)?.views).toBe(2);

    // A year reads in weeks or months; all time counts every view and compares with nothing.
    const year = await admin.overview.get({ websiteId: site.id, from: daysAgo(365) });

    expect(year.viewsSeries.bucket).toBe('month');
    expect(year.views.current).toBe(2);
    await expect(admin.overview.get({ websiteId: site.id })).resolves.toMatchObject({
      published: { current: 1, previous: null },
      views: { current: 2, previous: null, since: null },
    });
  });

  it('counts views only as far back as they are kept, and then compares nothing', async () => {
    const { admin, site } = await setup();
    const old = await admin.overview.get({ websiteId: site.id, from: daysAgo(500) });

    expect(old.views.since).not.toBeNull();
    expect(old.views.previous).toBeNull();
    await expect(
      admin.overview.get({ websiteId: site.id, from: daysAgo(1), to: daysAgo(3) }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('gives a member who sees only their own posts their own figures', async () => {
    const { orgId, admin, site } = await setup();

    const writer = clientAs(orgId, {
      permissions: [P.view, P.publish, P.allLanguages],
      userId: 'writer',
    });

    await admin.posts.create({ websiteId: site.id, title: 'Theirs', status: 'published' });
    await writer.posts.create({ websiteId: site.id, title: 'Mine', status: 'published' });

    await expect(
      writer.overview.get({ websiteId: site.id, from: daysAgo(7) }),
    ).resolves.toMatchObject({ published: { current: 1 } });
  });

  it("shows another organisation nothing, and refuses a member who can't see posts", async () => {
    const { orgId, site } = await setup();

    await expect(clientAs(newOrg()).overview.get({ websiteId: site.id })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(
      clientAs(orgId, { permissions: [] }).overview.get({ websiteId: site.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
