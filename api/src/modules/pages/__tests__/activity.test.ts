import { describe, expect, it } from 'vite-plus/test';
import { websiteWithEvents as setup } from '#/test/clients.ts';

describe("a page's timeline", () => {
  it('publishes created, edited, published, blocks, translated and deleted', async () => {
    const { admin, site, since } = await setup();
    const page = await admin.pages.create({ websiteId: site.id, name: 'About' });

    await admin.pages.update({
      id: page.id,
      name: 'About us',
      pageItems: [
        { id: 'b1', type: 'hero', order: 0 },
        { id: 'b2', type: 'text', order: 1 },
      ],
    });
    await admin.pages.update({
      id: page.id,
      status: 'published',
      pageItems: [{ id: 'b1', type: 'hero', order: 0, content: 'Hi' }],
    });

    // Saving the same translation twice puts it on the timeline once.
    for (let i = 0; i < 2; i += 1) {
      await admin.translations.upsert({
        objectType: 'page',
        objectId: page.id,
        language: 'mn',
        title: 'Бидний тухай',
      });
    }

    await admin.pages.remove({ id: page.id });

    const events = await since();

    expect(events.map((event) => [event.type, event.summary])).toEqual([
      ['content.page.created', 'Created page "About"'],
      ['content.page.changed', 'Renamed "About" to "About us"'],
      ['content.page.blocks_changed', 'Changed the blocks of "About us": 2 blocks added'],
      ['content.page.published', 'Published "About us"'],
      [
        'content.page.blocks_changed',
        'Changed the blocks of "About us": 1 block removed, 1 block changed',
      ],
      ['content.page.translated', 'Translated "About us" into mn'],
      ['content.page.deleted', 'Deleted page "About us"'],
    ]);
    expect(
      events.every(
        (event) =>
          event.entityType === 'content.page' &&
          event.entityId === page.id &&
          event.actorUserId === 'ann',
      ),
    ).toBe(true);
    expect(events[0]?.link).toBe(`/content/cms/${site.id}/pages/detail/${page.id}`);
    expect(events[1]?.payload).toEqual({
      pageId: page.id,
      websiteId: site.id,
      name: 'About us',
      field: 'name',
      before: 'About',
      after: 'About us',
    });
  });

  it("tells a website's server a restored page is back, one event a page", async () => {
    const { admin, site, since } = await setup();

    const live = await admin.pages.create({
      websiteId: site.id,
      name: 'Live',
      status: 'published',
    });

    const draft = await admin.pages.create({ websiteId: site.id, name: 'Draft' });

    await admin.pages.remove({ id: live.id });
    await admin.pages.remove({ id: draft.id });
    await admin.trash.restore({ kind: 'page', ids: [live.id, draft.id] });

    const restored = (await since()).filter((event) => event.type === 'content.page.restored');

    expect(restored).toHaveLength(2);
    expect(restored.map((event) => event.payload)).toEqual(
      expect.arrayContaining([
        { pageId: live.id, websiteId: site.id, name: 'Live', status: 'published' },
        { pageId: draft.id, websiteId: site.id, name: 'Draft', status: 'draft' },
      ]),
    );
  });

  it("keeps one organisation's page events from another", async () => {
    const { admin, site, since } = await setup();
    const other = await setup();

    await admin.pages.create({ websiteId: site.id, name: 'Private' });

    expect(await since()).toHaveLength(1);
    expect(await other.since()).toEqual([]);
  });
});
