import { describe, expect, it } from 'vite-plus/test';
import { websiteWithEvents as setup } from '#/test/clients.ts';

describe("a website's structure on its timeline", () => {
  it('publishes each category, tag and menu entry added, changed, translated, deleted and restored', async () => {
    const { admin, site, since } = await setup();
    const category = await admin.categories.create({ websiteId: site.id, name: 'Sport' });

    await admin.categories.update({ id: category.id, name: 'Sports' });
    await admin.categories.toggleStatus({ id: category.id });
    await admin.translations.upsert({
      objectType: 'category',
      objectId: category.id,
      language: 'mn',
      title: 'Спорт',
    });
    // The same text again changes nothing.
    await admin.translations.upsert({
      objectType: 'category',
      objectId: category.id,
      language: 'mn',
      title: 'Спорт',
    });
    await admin.categories.remove({ id: category.id });

    const tag = await admin.tags.create({ websiteId: site.id, name: 'Olympics' });

    await admin.tags.remove({ id: tag.id });

    const item = await admin.menus.create({ websiteId: site.id, label: 'Home', kind: 'header' });

    await admin.menus.update({ id: item.id, label: 'Front page' });
    await admin.menus.remove({ id: item.id });
    await admin.trash.restore({ kind: 'category', ids: [category.id] });
    await admin.trash.restore({ kind: 'tag', ids: [tag.id] });
    await admin.trash.restore({ kind: 'menuItem', ids: [item.id] });

    const events = await since();

    expect(events.map((event) => [event.type, event.summary])).toEqual([
      ['content.website.structure_changed', 'Added the category "Sport"'],
      ['content.website.structure_changed', 'Changed the category "Sports"'],
      ['content.website.structure_changed', 'Changed the category "Sports"'],
      ['content.website.structure_changed', 'Translated the category "Sports" into mn'],
      ['content.website.structure_changed', 'Deleted the category "Sports"'],
      ['content.website.structure_changed', 'Added the tag "Olympics"'],
      ['content.website.structure_changed', 'Deleted the tag "Olympics"'],
      ['content.website.structure_changed', 'Added the menu entry "Home"'],
      ['content.website.structure_changed', 'Changed the menu entry "Front page"'],
      ['content.website.structure_changed', 'Deleted the menu entry "Front page"'],
      ['content.website.structure_changed', 'Restored the category "Sports"'],
      ['content.website.structure_changed', 'Restored the tag "Olympics"'],
      ['content.website.structure_changed', 'Restored the menu entry "Front page"'],
    ]);
    expect(
      events.every(
        (event) =>
          event.entityType === 'content.website' &&
          event.entityId === site.id &&
          event.actorUserId === 'ann' &&
          event.payload.websiteId === site.id,
      ),
    ).toBe(true);
    expect(events[3]?.payload).toMatchObject({
      objectType: 'category',
      objectId: category.id,
      action: 'translated',
      language: 'mn',
    });
    expect(events[7]?.payload).toMatchObject({
      objectType: 'menu',
      objectId: item.id,
      objectName: 'Home',
      action: 'created',
    });
    expect(events[12]?.payload).toMatchObject({
      objectType: 'menu',
      objectId: item.id,
      action: 'restored',
    });
  });
});
