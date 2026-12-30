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

    const item = await admin.menus.create({ websiteId: site.id, label: 'Home', kind: 'main' });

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

  it('publishes pins, banners, placements, post types and field groups', async () => {
    const { admin, site, since } = await setup();

    await admin.websites.update({ id: site.id, kind: 'news' });
    await admin.websites.update({ id: site.id, bannersEnabled: true });

    expect((await since()).at(-1)).toMatchObject({
      type: 'content.website.changed',
      payload: { field: 'bannersEnabled', before: false, after: true },
    });

    const category = await admin.categories.create({ websiteId: site.id, name: 'Sport' });

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Derby',
      categoryIds: [category.id],
    });

    const skip = (await since()).length;

    await admin.categoryPins.set({ id: category.id, postIds: [post.id] });
    // The same pins again change nothing.
    await admin.categoryPins.set({ id: category.id, postIds: [post.id] });

    const slot = await admin.bannerPlacements.create({
      websiteId: site.id,
      code: 'top',
      name: 'Top',
    });

    await admin.bannerPlacements.update({ id: slot.id, width: 970 });

    const banner = await admin.banners.create({
      websiteId: site.id,
      name: 'Sale',
      placementIds: [slot.id],
    });

    await admin.banners.update({ id: banner.id, weight: 5 });
    await admin.banners.remove({ id: banner.id });
    await admin.bannerPlacements.remove({ id: slot.id });

    const type = await admin.postTypes.create({
      websiteId: site.id,
      code: 'match',
      label: 'Match',
      pluralLabel: 'Matches',
    });

    await admin.postTypes.update({ id: type.id, label: 'Game' });
    await admin.postTypes.remove({ id: type.id });

    const group = await admin.fieldGroups.create({
      websiteId: site.id,
      code: 'score',
      label: 'Score',
    });

    await admin.fieldGroups.update({ id: group.id, label: 'Result' });
    await admin.fieldGroups.remove({ id: group.id });

    const events = (await since()).slice(skip);

    expect(events.map((event) => [event.type, event.summary])).toEqual(
      [
        'Changed the category "Sport"',
        'Added the banner placement "Top"',
        'Changed the banner placement "Top"',
        'Added the banner "Sale"',
        'Changed the banner "Sale"',
        'Deleted the banner "Sale"',
        'Deleted the banner placement "Top"',
        'Added the post type "Match"',
        'Changed the post type "Game"',
        'Deleted the post type "Game"',
        'Added the field group "Score"',
        'Changed the field group "Result"',
        'Deleted the field group "Result"',
      ].map((summary) => ['content.website.structure_changed', summary]),
    );
    expect(events[3]?.payload).toEqual({
      websiteId: site.id,
      name: 'Blog',
      objectType: 'banner',
      objectId: banner.id,
      objectName: 'Sale',
      action: 'created',
    });
  });
});
