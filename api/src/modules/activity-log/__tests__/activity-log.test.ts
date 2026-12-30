import { readFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS as P } from '#/core.ts';
import { db } from '#/db/client.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

type Admin = ReturnType<typeof clientAs>;

/** Entries of the log, oldest first, as `[type, name, action, field]`. */
const logOf = async (client: Admin, websiteId: string) =>
  (await client.activity.list({ websiteId, perPage: 200 })).items
    .toReversed()
    .map((entry) => [entry.objectType, entry.objectName, entry.action, entry.field]);

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin' });
  const site = await admin.websites.create({ name: 'News', kind: 'news', languages: ['en', 'mn'] });
  const skip = (await logOf(admin, site.id)).length;

  /** What was logged since the website was made. */
  const since = async () => (await logOf(admin, site.id)).slice(skip);

  const latest = async () => {
    const { items } = await admin.activity.list({ websiteId: site.id, perPage: 1 });

    return items[0];
  };

  return { orgId, admin, site, since, latest };
};

describe('the activity log', () => {
  it("keeps each field a post's edit changed, with its values unless they are long", async () => {
    const { admin, site, since } = await setup();
    const post = await admin.posts.create({ websiteId: site.id, title: 'Vote' });

    await admin.posts.update({ id: post.id, title: 'Budget vote', content: '<p>Long text</p>' });
    // Saved again as it is: nothing changed, so nothing is logged.
    await admin.posts.update({ id: post.id, title: 'Budget vote' });

    expect(await since()).toEqual([
      ['post', 'Vote', 'created', null],
      ['post', 'Budget vote', 'changed', 'title'],
      ['post', 'Budget vote', 'changed', 'content'],
      // Written from the text, as the member gave none.
      ['post', 'Budget vote', 'changed', 'excerpt'],
    ]);

    const { items } = await admin.activity.list({ websiteId: site.id });

    expect(items.find((entry) => entry.field === 'title')).toMatchObject({
      objectId: post.id,
      userId: 'admin',
      before: 'Vote',
      after: 'Budget vote',
    });
    expect(items.find((entry) => entry.field === 'content')).toMatchObject({
      before: null,
      after: null,
    });
  });

  it('keeps what happened to pages, categories, tags and menus, and through the Trash', async () => {
    const { admin, site, since } = await setup();
    const websiteId = site.id;
    const page = await admin.pages.create({ websiteId, name: 'About' });

    await admin.pages.update({ id: page.id, name: 'About us' });
    await admin.pages.remove({ id: page.id });
    await admin.trash.restore({ kind: 'page', ids: [page.id] });

    const category = await admin.categories.create({ websiteId, name: 'Politics' });

    await admin.categories.update({ id: category.id, description: 'About politics' });
    await admin.categories.update({ id: category.id, description: 'About politics' });
    await admin.categories.update({ id: category.id, language: 'mn', name: 'Улс төр' });
    await admin.categories.remove({ id: category.id });
    await admin.trash.purge({ kind: 'category', ids: [category.id] });

    const tag = await admin.tags.create({ websiteId, name: 'Vote' });

    await admin.tags.update({ id: tag.id, colorCode: '#ff0000' });

    const item = await admin.menus.create({ websiteId, kind: 'main', label: 'Home', url: '/' });

    await admin.menus.update({ id: item.id, label: 'Front page' });

    expect(await since()).toEqual([
      ['page', 'About', 'created', null],
      ['page', 'About us', 'changed', 'name'],
      ['page', 'About us', 'trashed', null],
      ['page', 'About us', 'restored', null],
      ['category', 'Politics', 'created', null],
      ['category', 'Politics', 'changed', 'description'],
      ['category', 'Politics', 'translated', null],
      ['category', 'Politics', 'trashed', null],
      ['category', 'Politics', 'deleted', null],
      ['tag', 'Vote', 'created', null],
      ['tag', 'Vote', 'changed', 'colorCode'],
      ['menu', 'Home', 'created', null],
      ['menu', 'Front page', 'changed', 'label'],
    ]);
  });

  it('keeps what happened to banners, custom fields, post types, words and settings', async () => {
    const { admin, site, since, latest } = await setup();
    const websiteId = site.id;

    await admin.websites.update({ id: websiteId, name: 'Daily news', bannersEnabled: true });

    const placement = await admin.bannerPlacements.create({ websiteId, name: 'Top', code: 'top' });
    const banner = await admin.banners.create({ websiteId, name: 'Bank' });

    await admin.banners.update({ id: banner.id, placementIds: [placement.id] });

    const changed = await latest();

    expect(changed).toMatchObject({ field: 'placementIds', before: [], after: [placement.id] });
    // The log says which placement by name.
    await expect(admin.activity.list({ websiteId })).resolves.toMatchObject({
      names: { [placement.id]: 'Top' },
    });

    await admin.banners.remove({ id: banner.id });
    await admin.bannerPlacements.remove({ id: placement.id });

    const type = await admin.postTypes.create({
      websiteId,
      code: 'event',
      label: 'Event',
      pluralLabel: 'Events',
    });

    await admin.postTypes.update({ id: type.id, isActive: false });
    await admin.postTypes.remove({ id: type.id });

    const group = await admin.fieldGroups.create({ websiteId, code: 'seo', label: 'SEO' });

    await admin.fieldGroups.update({ id: group.id, label: 'Search' });
    await admin.fieldGroups.remove({ id: group.id });

    const word = await admin.spellingWords.create({ websiteId, word: 'Монцамэ' });

    await admin.spellingWords.create({ websiteId, word: 'Монцамэ' });
    await admin.spellingWords.remove({ id: word.id });

    expect(await since()).toEqual([
      ['website', 'Daily news', 'changed', 'name'],
      ['website', 'Daily news', 'changed', 'bannersEnabled'],
      ['bannerPlacement', 'Top', 'created', null],
      ['banner', 'Bank', 'created', null],
      ['banner', 'Bank', 'changed', 'placementIds'],
      ['banner', 'Bank', 'deleted', null],
      ['bannerPlacement', 'Top', 'deleted', null],
      ['postType', 'Event', 'created', null],
      ['postType', 'Event', 'changed', 'isActive'],
      ['postType', 'Event', 'deleted', null],
      ['fieldGroup', 'SEO', 'created', null],
      ['fieldGroup', 'Search', 'changed', 'label'],
      ['fieldGroup', 'Search', 'deleted', null],
      ['spellingWord', 'Монцамэ', 'created', null],
      ['spellingWord', 'Монцамэ', 'deleted', null],
    ]);
  });

  it('shows roles, members’ access and deleted websites only to who manages the team', async () => {
    const { orgId, admin, site } = await setup();
    const category = await admin.categories.create({ websiteId: site.id, name: 'Sport' });
    const other = await admin.websites.create({ name: 'Old site' });
    const role = await admin.roles.create({ name: 'Regional editor', permissions: [P.view] });

    await admin.team.set({ userId: 'bat', roleId: role.id });
    await admin.categoryAccess.set({
      websiteId: site.id,
      userId: 'bat',
      categoryIds: [category.id],
    });
    await admin.websites.remove({ id: other.id });

    const { items } = await admin.activity.list({ websiteId: site.id });

    expect(items.slice(0, 4)).toMatchObject([
      { objectType: 'website', objectName: 'Old site', action: 'deleted', websiteId: null },
      { objectType: 'member', objectId: 'bat', field: 'categoryIds', after: [category.id] },
      { objectType: 'member', objectId: 'bat', field: 'role', after: 'Regional editor' },
      { objectType: 'role', objectName: 'Regional editor', action: 'created' },
    ]);

    const reader = clientAs(orgId, { userId: 'reader', permissions: [P.view, P.activity] });
    const seen = await reader.activity.list({ websiteId: site.id });

    expect(new Set(seen.items.map((entry) => entry.objectType))).toEqual(
      new Set(['category', 'website']),
    );
    expect(seen.items.some((entry) => entry.objectName === 'Old site')).toBe(false);
  });

  it("leaves out the posts a member's categories don't cover, and other websites", async () => {
    const { orgId, admin, site } = await setup();
    const websiteId = site.id;
    const sport = await admin.categories.create({ websiteId, name: 'Sport' });
    const other = await admin.websites.create({ name: 'Other' });

    await admin.posts.create({ websiteId, title: 'Match', categoryIds: [sport.id] });
    await admin.posts.create({ websiteId, title: 'Vote' });
    await admin.posts.create({ websiteId: other.id, title: 'Elsewhere' });
    await admin.categoryAccess.set({ websiteId, userId: 'reader', categoryIds: [sport.id] });

    const reader = clientAs(orgId, { userId: 'reader', permissions: [P.view, P.activity] });

    const titles = async (client: Admin) =>
      (await client.activity.list({ websiteId })).items
        .filter((entry) => entry.objectType === 'post')
        .map((entry) => entry.objectName);

    expect(await titles(admin)).toEqual(['Vote', 'Match']);
    expect(await titles(reader)).toEqual(['Match']);
  });

  it('needs its own right, which shows what everyone did', async () => {
    const { orgId, admin, site } = await setup();
    const websiteId = site.id;

    await admin.posts.create({ websiteId, title: 'Vote' });

    const reporter = clientAs(orgId, { userId: 'reporter', permissions: [P.view, P.reports] });
    const reader = clientAs(orgId, { userId: 'reader', permissions: [P.view, P.activity] });

    await expect(reporter.activity.list({ websiteId })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });

    const { items } = await reader.activity.list({ websiteId });

    expect(items[0]).toMatchObject({ objectName: 'Vote', userId: 'admin' });
  });

  it('migration 0050 gives the right to every role that reads the reports, once', async () => {
    const admin = clientAs(newOrg());
    const desk = await admin.roles.create({ name: 'Desk', permissions: [P.view, P.reports] });
    const writers = await admin.roles.create({ name: 'Writers', permissions: [P.view] });

    const migration = readFileSync(
      new URL('../../../../drizzle/0050_activity_right.sql', import.meta.url),
      'utf8',
    );

    for (const statement of migration.split('--> statement-breakpoint')) {
      await db.execute(sql.raw(statement));
    }

    const { roles } = await admin.roles.list({});
    const permissionsOf = (id: string) => roles.find((role) => role.id === id)?.permissions;

    expect(permissionsOf(desk.id)).toEqual([P.view, P.reports, P.activity]);
    expect(permissionsOf(writers.id)).toEqual([P.view]);
    expect(
      roles
        .find((role) => role.key === 'editor')
        ?.permissions.filter((action) => action === P.activity),
    ).toHaveLength(1);
  });

  it('narrows by type, action, member and name, a page at a time', async () => {
    const { orgId, admin, site } = await setup();
    const websiteId = site.id;
    const writer = clientAs(orgId, { userId: 'writer' });

    for (const title of ['One', 'Two']) {
      await admin.posts.create({ websiteId, title, status: 'published' });
    }

    await writer.tags.create({ websiteId, name: 'One more' });

    const names = async (narrow: {
      search?: string;
      rules?: { path: string; op: string; value: unknown }[];
    }) =>
      (
        await admin.activity.list({
          websiteId,
          search: narrow.search,
          filter: narrow.rules && JSON.stringify({ match: 'all', rules: narrow.rules }),
        })
      ).items.map((entry) => `${entry.action} ${entry.objectName}`);

    expect(await names({ search: 'one' })).toEqual([
      'created One more',
      'published One',
      'created One',
    ]);
    expect(
      await names({
        rules: [
          { path: 'subject.objectType', op: 'in', value: ['post'] },
          { path: 'subject.action', op: 'in', value: ['published'] },
        ],
      }),
    ).toEqual(['published Two', 'published One']);
    expect(
      await names({ rules: [{ path: 'subject.userId', op: 'in', value: ['writer'] }] }),
    ).toEqual(['created One more']);

    const first = await admin.activity.list({ websiteId, perPage: 4 });
    const second = await admin.activity.list({ websiteId, perPage: 4, page: 2 });

    // Two events for each post, the tag and the website itself.
    expect(first.totalCount).toBe(6);
    expect(new Set([...first.items, ...second.items].map((entry) => entry.id)).size).toBe(6);
  });
});
