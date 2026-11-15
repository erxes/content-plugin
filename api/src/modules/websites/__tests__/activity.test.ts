import { describe, expect, it } from 'vite-plus/test';
import { clientAs, eventsOf, newOrg } from '#/test/clients.ts';

describe("a website's timeline", () => {
  it('publishes its settings, languages and API key, never the key', async () => {
    const orgId = newOrg();
    const admin = clientAs(orgId, { userId: 'ann' });
    const site = await admin.websites.create({ name: 'Blog' });

    await admin.websites.update({ id: site.id, name: 'News', languages: ['en', 'mn'] });
    await admin.websites.update({ id: site.id, domain: 'news.mn', languages: ['en'] });

    const { key } = await admin.websiteKeys.replace({ websiteId: site.id });
    const second = await admin.websiteKeys.replace({ websiteId: site.id, access: 'write' });

    await admin.websiteKeys.remove({ websiteId: site.id });
    // No key left: nothing to delete, nothing published.
    await admin.websiteKeys.remove({ websiteId: site.id });

    const events = await eventsOf(orgId);

    expect(events.map((event) => [event.type, event.summary])).toEqual([
      ['content.website.created', 'Created website "Blog"'],
      ['content.website.changed', 'Renamed "Blog" to "News"'],
      ['content.website.language_added', 'Added mn to "News"'],
      ['content.website.changed', 'Changed the domain of "News"'],
      ['content.website.language_removed', 'Removed mn from "News"'],
      ['content.website.key_created', 'Created the read API key of "News"'],
      ['content.website.key_replaced', 'Replaced the write API key of "News"'],
      ['content.website.key_deleted', 'Deleted the write API key of "News"'],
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

    const published = JSON.stringify(events);

    expect(published).not.toContain(key.slice(-8));
    expect(published).not.toContain(second.preview);
  });

  it("keeps one organisation's website events from another", async () => {
    const orgId = newOrg();

    await clientAs(orgId).websites.create({ name: 'Private' });

    expect(await eventsOf(orgId)).toHaveLength(1);
    expect(await eventsOf(newOrg())).toEqual([]);
  });
});
