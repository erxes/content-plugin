import { call } from '@orpc/server';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS as P } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { publicStructure } from '#/modules/public/structure.ts';
import { purgeTrash } from '#/modules/trash/purge.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin' });
  const site = await admin.websites.create({ name: 'News' });

  return { orgId, admin, site };
};

/** The website as its portal reads it. */
const siteOf = (orgId: string, websiteId: string) => ({
  context: {
    site: { orgId, websiteId, access: 'read' as const, keyKind: 'secret' as const, customer: null },
  },
});

describe('the Trash of pages, categories, tags and menu entries', () => {
  it('hides each kind from members and the website until it is restored', async () => {
    const { orgId, admin, site } = await setup();
    const websiteId = site.id;
    const portal = siteOf(orgId, websiteId);
    const page = await admin.pages.create({ websiteId, name: 'About', status: 'published' });
    const category = await admin.categories.create({ websiteId, name: 'World' });
    const tag = await admin.tags.create({ websiteId, name: 'Sport' });

    const entry = await admin.menus.create({
      websiteId,
      kind: 'main',
      label: 'About us',
      linkType: 'page',
      targets: [page.id],
    });

    await admin.pages.remove({ id: page.id });

    // The entry stays, but no longer links to the trashed page.
    await expect(call(publicStructure.menuList, {}, portal)).resolves.toMatchObject([
      { id: entry.id, url: '', linked: [] },
    ]);

    await admin.categories.remove({ id: category.id });
    await admin.tags.remove({ id: tag.id });
    await admin.menus.remove({ id: entry.id });

    await expect(admin.pages.get({ id: page.id })).rejects.toMatchObject({ status: 404 });
    await expect(admin.pages.update({ id: page.id, name: 'X' })).rejects.toMatchObject({
      status: 404,
    });
    await expect(admin.categories.get({ id: category.id })).rejects.toMatchObject({
      status: 404,
    });
    await expect(admin.tags.get({ id: tag.id })).rejects.toMatchObject({ status: 404 });
    await expect(admin.menus.get({ id: entry.id })).rejects.toMatchObject({ status: 404 });
    await expect(admin.pages.list({ websiteId })).resolves.toMatchObject({ totalCount: 0 });
    await expect(admin.categories.list({ websiteId })).resolves.toMatchObject({ totalCount: 0 });
    await expect(admin.tags.list({ websiteId })).resolves.toMatchObject({ totalCount: 0 });
    await expect(admin.menus.list({ websiteId })).resolves.toEqual([]);
    await expect(call(publicStructure.pageList, {}, portal)).resolves.toEqual([]);
    await expect(call(publicStructure.page, { key: 'about' }, portal)).rejects.toMatchObject({
      status: 404,
    });
    await expect(call(publicStructure.categoryList, {}, portal)).resolves.toEqual([]);
    await expect(call(publicStructure.tagList, {}, portal)).resolves.toEqual([]);
    await expect(call(publicStructure.menuList, {}, portal)).resolves.toEqual([]);

    await expect(admin.trash.list({ websiteId, kind: 'page' })).resolves.toMatchObject({
      totalCount: 1,
      items: [{ id: page.id, name: 'About', deletedBy: 'admin' }],
    });
    await expect(
      admin.trash.list({ websiteId, kind: 'menuItem', search: 'US' }),
    ).resolves.toMatchObject({ items: [{ id: entry.id, name: 'About us' }] });
    await expect(admin.trash.list({ websiteId, kind: 'tag', search: 'nope' })).resolves.toEqual({
      items: [],
      totalCount: 0,
    });
    await expect(admin.trash.count({ websiteId })).resolves.toEqual({
      post: 0,
      page: 1,
      category: 1,
      tag: 1,
      menuItem: 1,
    });

    await expect(admin.trash.restore({ kind: 'page', ids: [page.id] })).resolves.toEqual({
      ids: [page.id],
    });
    await admin.trash.restore({ kind: 'category', ids: [category.id] });
    await admin.trash.restore({ kind: 'tag', ids: [tag.id] });
    await admin.trash.restore({ kind: 'menuItem', ids: [entry.id] });

    await expect(call(publicStructure.page, { key: 'about' }, portal)).resolves.toMatchObject({
      id: page.id,
    });
    await expect(call(publicStructure.categoryList, {}, portal)).resolves.toMatchObject([
      { id: category.id },
    ]);
    await expect(call(publicStructure.tagList, {}, portal)).resolves.toMatchObject([
      { id: tag.id },
    ]);
    await expect(call(publicStructure.menuList, {}, portal)).resolves.toMatchObject([
      { id: entry.id, url: '/about', linked: [{ id: page.id }] },
    ]);
    await expect(admin.trash.count({ websiteId })).resolves.toMatchObject({
      page: 0,
      category: 0,
      tag: 0,
      menuItem: 0,
    });
  });

  it('lifts the pages and tags under a trashed one, and restores to the top level when the parent is gone', async () => {
    const { admin, site } = await setup();
    const websiteId = site.id;
    const parent = await admin.pages.create({ websiteId, name: 'Company' });
    const child = await admin.pages.create({ websiteId, name: 'Team', parentId: parent.id });
    const leaf = await admin.pages.create({ websiteId, name: 'Jobs', parentId: parent.id });

    await admin.pages.remove({ id: child.id });
    await admin.pages.remove({ id: parent.id });

    // A page under it in use moves to the top level, as the hard delete did.
    await expect(admin.pages.get({ id: leaf.id })).resolves.toMatchObject({
      page: { parentId: null },
    });

    await admin.trash.restore({ kind: 'page', ids: [child.id] });
    await expect(admin.pages.get({ id: child.id })).resolves.toMatchObject({
      page: { parentId: null },
    });

    const places = await admin.tags.create({ websiteId, name: 'Places' });
    const city = await admin.tags.create({ websiteId, name: 'City', parentId: places.id });

    await admin.tags.remove({ id: city.id });
    await admin.trash.restore({ kind: 'tag', ids: [city.id] });
    // Its parent is still in use, so it goes back under it.
    await expect(admin.tags.get({ id: city.id })).resolves.toMatchObject({
      tag: { parentId: places.id },
    });
  });

  it('trashes and restores a menu entry with the entries under it', async () => {
    const { admin, site } = await setup();
    const websiteId = site.id;
    const top = await admin.menus.create({ websiteId, kind: 'main', label: 'Top' });

    const sub = await admin.menus.create({
      websiteId,
      kind: 'main',
      label: 'Sub',
      parentId: top.id,
    });

    const alone = await admin.menus.create({ websiteId, kind: 'main', label: 'Alone' });

    const deep = await admin.menus.create({
      websiteId,
      kind: 'main',
      label: 'Deep',
      parentId: sub.id,
    });

    await admin.menus.remove({ id: top.id });

    // The Trash lists the entry deleted, not those that went with it.
    await expect(admin.trash.list({ websiteId, kind: 'menuItem' })).resolves.toMatchObject({
      totalCount: 1,
      items: [{ id: top.id }],
    });
    await expect(admin.trash.count({ websiteId })).resolves.toMatchObject({ menuItem: 1 });
    await expect(admin.menus.list({ websiteId })).resolves.toMatchObject([{ id: alone.id }]);

    const { ids } = await admin.trash.restore({ kind: 'menuItem', ids: [top.id] });

    expect(ids.toSorted()).toEqual([top.id, sub.id, deep.id].toSorted());
    await expect(admin.menus.get({ id: deep.id })).resolves.toMatchObject({
      item: { parentId: sub.id },
    });
  });

  it('deletes forever, all or none, only what is in the Trash', async () => {
    const { admin, site } = await setup();
    const websiteId = site.id;
    const gone = await admin.tags.create({ websiteId, name: 'Gone' });
    const kept = await admin.tags.create({ websiteId, name: 'Kept' });

    await admin.tags.remove({ id: gone.id });

    await expect(admin.trash.purge({ kind: 'tag', ids: [gone.id, kept.id] })).rejects.toMatchObject(
      { status: 404 },
    );
    await expect(admin.trash.purge({ kind: 'tag', ids: [gone.id] })).resolves.toEqual({
      deletedCount: 1,
    });
    await expect(admin.trash.list({ websiteId, kind: 'tag' })).resolves.toMatchObject({
      totalCount: 0,
    });
    await expect(admin.trash.restore({ kind: 'tag', ids: [gone.id] })).rejects.toMatchObject({
      status: 404,
    });
    // The slug is free again.
    await expect(admin.tags.create({ websiteId, name: 'Gone' })).resolves.toMatchObject({
      slug: 'gone',
    });
    await expect(admin.tags.get({ id: kept.id })).resolves.toMatchObject({ tag: { name: 'Kept' } });
  });

  it("deletes forever what core's job finds in the Trash for 30 days", async () => {
    const { orgId, admin, site } = await setup();
    const websiteId = site.id;
    const old = await admin.pages.create({ websiteId, name: 'Old' });
    const recent = await admin.categories.create({ websiteId, name: 'Recent' });

    await admin.pages.remove({ id: old.id });
    await admin.categories.remove({ id: recent.id });
    await withOrg(orgId, (tx) =>
      tx.execute(sql`update content_pages set deleted_at = now() - interval '31 days'`),
    );

    await purgeTrash(orgId);

    await expect(admin.trash.count({ websiteId })).resolves.toMatchObject({
      page: 0,
      category: 1,
    });
    await expect(admin.trash.restore({ kind: 'page', ids: [old.id] })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('needs the manage permission, and counts only the posts the member may see', async () => {
    const { orgId, admin, site } = await setup();
    const websiteId = site.id;
    const tag = await admin.tags.create({ websiteId, name: 'Sport' });

    const writer = clientAs(orgId, {
      userId: 'writer',
      permissions: [P.view, P.submit, P.edit, P.delete, P.allLanguages],
    });

    const own = await writer.posts.create({ websiteId, title: 'Mine' });
    const theirs = await admin.posts.create({ websiteId, title: 'Theirs' });

    await writer.posts.remove({ id: own.id });
    await admin.posts.remove({ id: theirs.id });
    await admin.tags.remove({ id: tag.id });

    await expect(writer.trash.count({ websiteId })).resolves.toMatchObject({ post: 1, tag: 1 });
    await expect(admin.trash.count({ websiteId })).resolves.toMatchObject({ post: 2 });
    await expect(writer.trash.list({ websiteId, kind: 'tag' })).rejects.toMatchObject({
      status: 403,
    });
    await expect(writer.trash.restore({ kind: 'tag', ids: [tag.id] })).rejects.toMatchObject({
      status: 403,
    });
    await expect(writer.trash.purge({ kind: 'tag', ids: [tag.id] })).rejects.toMatchObject({
      status: 403,
    });
    await expect(writer.tags.remove({ id: tag.id })).rejects.toMatchObject({ status: 403 });

    // Another organisation sees none of it.
    const outsider = clientAs(newOrg());

    await expect(outsider.trash.restore({ kind: 'tag', ids: [tag.id] })).rejects.toMatchObject({
      status: 404,
    });
  });
});
