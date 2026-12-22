import { call } from '@orpc/server';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS as P } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { posts } from '#/db/schema/posts.ts';
import { purgeTrash } from '#/modules/trash/purge.ts';
import { countView } from '#/modules/posts/views.ts';
import { publicPosts } from '#/modules/public/posts.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

const DAY = 24 * 60 * 60 * 1000;

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin' });
  const site = await admin.websites.create({ name: 'News', kind: 'news' });

  const live = await admin.posts.create({
    websiteId: site.id,
    title: 'Budget vote',
    status: 'published',
  });

  const draft = await admin.posts.create({ websiteId: site.id, title: 'Road works' });

  return { orgId, admin, site, live, draft };
};

/** The website as its portal reads it. */
const siteOf = (orgId: string, websiteId: string) => ({
  context: {
    site: { orgId, websiteId, access: 'read' as const, keyKind: 'secret' as const, customer: null },
  },
});

const titlesOf = async (admin: ReturnType<typeof clientAs>, websiteId: string, trashed?: boolean) =>
  (await admin.posts.list({ websiteId, trashed })).posts.map((post) => post.title);

describe('the Trash', () => {
  it('hides a trashed post everywhere until it is restored, keeping its slug', async () => {
    const { orgId, admin, site, live, draft } = await setup();

    await withOrg(orgId, (tx) => countView(tx, { id: live.id, orgId }));
    await expect(admin.posts.remove({ id: live.id })).resolves.toEqual({ id: live.id });

    expect(await titlesOf(admin, site.id)).toEqual(['Road works']);
    const trash = await admin.posts.list({ websiteId: site.id, trashed: true });

    expect(trash).toMatchObject({ totalCount: 1, posts: [{ id: live.id, deletedBy: 'admin' }] });
    expect(trash.posts[0]?.deletedAt).toBeInstanceOf(Date);
    await expect(admin.posts.get({ id: live.id })).rejects.toMatchObject({ status: 404 });
    await expect(admin.posts.update({ id: live.id, title: 'New' })).rejects.toMatchObject({
      status: 404,
    });
    await expect(admin.posts.remove({ id: live.id })).rejects.toMatchObject({ status: 404 });
    await expect(admin.posts.mostViewed({ websiteId: site.id })).resolves.toEqual([]);
    await expect(
      call(publicPosts.get, { key: live.id, by: 'id' }, siteOf(orgId, site.id)),
    ).rejects.toMatchObject({ status: 404 });
    await expect(call(publicPosts.list, {}, siteOf(orgId, site.id))).resolves.toMatchObject({
      totalCount: 0,
    });

    const overview = await admin.overview.get({ websiteId: site.id });

    expect(overview).toMatchObject({ published: { current: 0 }, attention: { drafts: 1 } });
    expect(overview.mostViewed).toEqual([]);

    // Its slug stays taken while it waits, so it comes back as it was.
    await expect(
      admin.posts.create({ websiteId: site.id, title: 'Budget vote' }),
    ).resolves.toMatchObject({ slug: `${live.slug}_2` });
    await expect(admin.posts.restore({ ids: [draft.id] })).rejects.toMatchObject({ status: 404 });
    await expect(admin.posts.restore({ ids: [live.id] })).resolves.toEqual({ ids: [live.id] });

    await expect(admin.posts.get({ id: live.id })).resolves.toMatchObject({
      post: { slug: live.slug, status: 'published', deletedAt: null, deletedBy: null },
    });
    await expect(
      call(publicPosts.get, { key: live.id, by: 'id' }, siteOf(orgId, site.id)),
    ).resolves.toMatchObject({ id: live.id });
    expect(await titlesOf(admin, site.id, true)).toEqual([]);
  });

  it('drops a trashed post from review, pins and menus', async () => {
    const { admin, site, live, draft } = await setup();
    const category = await admin.categories.create({ websiteId: site.id, name: 'City' });

    await admin.posts.update({ id: live.id, categoryIds: [category.id] });
    await admin.categoryPins.set({ id: category.id, postIds: [live.id] });
    await admin.reviews.request({ id: draft.id });

    const menu = await admin.menus.create({
      websiteId: site.id,
      label: 'Vote',
      kind: 'main',
      linkType: 'post',
      targets: [live.id],
    });

    await admin.posts.removeMany({ ids: [live.id, draft.id] });

    await expect(admin.reviews.count({ websiteId: site.id })).resolves.toEqual({ count: 0 });
    await expect(admin.categoryPins.get({ id: category.id })).resolves.toEqual([]);
    await expect(admin.menus.get({ id: menu.id })).resolves.toMatchObject({
      item: { linked: [] },
    });
    await expect(
      admin.categoryPins.set({ id: category.id, postIds: [live.id] }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      admin.translations.upsert({ objectType: 'post', objectId: live.id, language: 'mn' }),
    ).rejects.toMatchObject({ status: 404 });

    await admin.posts.restore({ ids: [live.id, draft.id] });

    await expect(admin.reviews.count({ websiteId: site.id })).resolves.toEqual({ count: 1 });
    await expect(admin.categoryPins.get({ id: category.id })).resolves.toMatchObject([
      { id: live.id },
    ]);
  });

  it('deletes forever only what is in the Trash', async () => {
    const { admin, site, live, draft } = await setup();

    await expect(admin.posts.purge({ ids: [live.id] })).rejects.toMatchObject({ status: 404 });

    await admin.posts.removeMany({ ids: [live.id, draft.id] });

    await expect(admin.posts.purge({ ids: [live.id] })).resolves.toEqual({ deletedCount: 1 });
    expect(await titlesOf(admin, site.id, true)).toEqual(['Road works']);
    await expect(admin.posts.restore({ ids: [live.id] })).rejects.toMatchObject({ status: 404 });
  });

  it('needs the delete permission to trash, restore or delete forever', async () => {
    const { orgId, admin, live } = await setup();

    const editor = clientAs(orgId, {
      userId: 'editor',
      permissions: [P.view, P.publish, P.edit, P.approve, P.allAuthors, P.allLanguages],
    });

    await expect(editor.posts.remove({ id: live.id })).rejects.toMatchObject({ status: 403 });
    await admin.posts.remove({ id: live.id });
    await expect(editor.posts.restore({ ids: [live.id] })).rejects.toMatchObject({ status: 403 });
    await expect(editor.posts.purge({ ids: [live.id] })).rejects.toMatchObject({ status: 403 });

    // Another organisation sees nothing of it.
    await expect(clientAs(newOrg()).posts.restore({ ids: [live.id] })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('deletes posts trashed 30 days ago for good, as no one', async () => {
    const { orgId, admin, site, live, draft } = await setup();

    await admin.posts.removeMany({ ids: [live.id, draft.id] });
    await withOrg(orgId, (tx) =>
      tx
        .update(posts)
        .set({ deletedAt: new Date(Date.now() - 31 * DAY) })
        .where(sql`${posts.id} = ${live.id}`),
    );

    await purgeTrash(orgId);

    expect(await titlesOf(admin, site.id, true)).toEqual(['Road works']);

    const { auditLog } = await admin.reports.get({ websiteId: site.id });

    expect(auditLog[0]).toMatchObject({
      kind: 'deleted',
      postId: live.id,
      postTitle: 'Budget vote',
      userId: null,
    });

    // Run again, it finds nothing more to delete.
    await purgeTrash(orgId);
    expect(await titlesOf(admin, site.id, true)).toEqual(['Road works']);
  });
});
