import { describe, expect, it } from 'vite-plus/test';
import { clientAs, eventsOf, newOrg } from '#/test/clients.ts';

describe("a website's timeline", () => {
  it('publishes its settings and languages', async () => {
    const orgId = newOrg();
    const admin = clientAs(orgId, { userId: 'ann' });
    const site = await admin.websites.create({ name: 'Blog' });

    await admin.websites.update({ id: site.id, name: 'News', languages: ['en', 'mn'] });
    await admin.websites.update({ id: site.id, domain: 'news.mn', languages: ['en'] });
    await admin.websites.update({ id: site.id, portalAccess: 'write' });
    await admin.websites.update({ id: site.id, portalApiEnabled: false });

    const events = await eventsOf(orgId);

    expect(events.map((event) => [event.type, event.summary])).toEqual([
      ['content.website.created', 'Created website "Blog"'],
      ['content.website.changed', 'Renamed "Blog" to "News"'],
      ['content.website.language_added', 'Added mn to "News"'],
      ['content.website.changed', 'Changed the domain of "News"'],
      ['content.website.language_removed', 'Removed mn from "News"'],
      ['content.website.changed', 'Changed the portal access of "News"'],
      ['content.website.changed', 'Changed the website API of "News"'],
    ]);
    expect(
      events.every(
        (event) =>
          event.entityType === 'content.website' &&
          event.entityId === site.id &&
          event.actorUserId === 'ann' &&
          event.link === `/content/record/website/${site.id}`,
      ),
    ).toBe(true);
    expect(events[3]?.payload).toMatchObject({ field: 'domain', before: '', after: 'news.mn' });
    expect(events[5]?.payload).toMatchObject({
      field: 'portalAccess',
      before: 'read',
      after: 'write',
    });
    expect(events[6]?.payload).toMatchObject({
      field: 'portalApiEnabled',
      before: true,
      after: false,
    });
  });

  it("keeps one organisation's website events from another", async () => {
    const orgId = newOrg();

    await clientAs(orgId).websites.create({ name: 'Private' });

    expect(await eventsOf(orgId)).toHaveLength(1);
    expect(await eventsOf(newOrg())).toEqual([]);
  });
});
