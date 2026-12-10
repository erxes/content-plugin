import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

const setup = async () => {
  const orgId = newOrg();
  const ann = clientAs(orgId, { userId: 'ann' });
  const bob = clientAs(orgId, { userId: 'bob' });
  const site = await ann.websites.create({ name: 'News', languages: ['en'] });
  const post = await ann.posts.create({ websiteId: site.id, title: 'Hello' });
  const page = await ann.pages.create({ websiteId: site.id, name: 'About' });

  const postEditors = async () =>
    (await bob.posts.list({ websiteId: site.id })).posts.map((row) => row.editingBy);

  const pageEditors = async () =>
    (await bob.pages.list({ websiteId: site.id })).pages.map((row) => row.editingBy);

  return { orgId, ann, bob, site, post, page, postEditors, pageEditors };
};

const onPost = (objectId: string, takeOver = false) => ({
  objectType: 'post' as const,
  objectId,
  takeOver,
});

describe('edit locks', () => {
  it('keeps a post with its editor until another member takes it over', async () => {
    const { ann, bob, post, postEditors } = await setup();

    expect(await postEditors()).toEqual([null]);
    expect(await ann.locks.lock(onPost(post.id))).toMatchObject({ userId: 'ann', held: true });
    expect(await postEditors()).toEqual(['ann']);

    // Renewing keeps it; another member opening it is told who has it.
    expect(await ann.locks.lock(onPost(post.id))).toMatchObject({ userId: 'ann', held: true });
    expect(await bob.locks.lock(onPost(post.id))).toMatchObject({ userId: 'ann', held: false });

    expect(await bob.locks.lock(onPost(post.id, true))).toMatchObject({
      userId: 'bob',
      held: true,
    });
    expect(await postEditors()).toEqual(['bob']);

    // Ann's next renewal learns that Bob took it.
    expect(await ann.locks.lock(onPost(post.id))).toMatchObject({ userId: 'bob', held: false });
  });

  it('locks pages apart from posts, and shows who edits them in the pages list', async () => {
    const { ann, bob, page, postEditors, pageEditors } = await setup();
    const onPage = { objectType: 'page' as const, objectId: page.id };

    expect(await ann.locks.lock(onPage)).toMatchObject({ userId: 'ann', held: true });
    expect(await pageEditors()).toEqual(['ann']);
    expect(await postEditors()).toEqual([null]);
    expect(await bob.locks.lock(onPage)).toMatchObject({ userId: 'ann', held: false });

    await expect(bob.pages.update({ id: page.id, name: 'Stale' })).rejects.toMatchObject({
      code: 'CONFLICT',
      data: { userId: 'ann' },
    });

    expect(await ann.locks.unlock(onPage)).toEqual({ released: true });
    expect(await pageEditors()).toEqual([null]);
  });

  it('refuses a save from a member another member took the post from', async () => {
    const { ann, bob, post } = await setup();

    await ann.locks.lock(onPost(post.id));
    await bob.locks.lock(onPost(post.id, true));

    await expect(ann.posts.update({ id: post.id, title: 'Stale' })).rejects.toMatchObject({
      code: 'CONFLICT',
      data: { userId: 'bob' },
    });
    expect(await bob.posts.update({ id: post.id, title: 'Fresh' })).toMatchObject({
      title: 'Fresh',
    });
  });

  it('frees a post its editor leaves, and only its editor frees it', async () => {
    const { ann, bob, post, postEditors } = await setup();
    const target = { objectType: 'post' as const, objectId: post.id };

    await ann.locks.lock(target);

    expect(await bob.locks.unlock(target)).toEqual({ released: false });
    expect(await postEditors()).toEqual(['ann']);
    expect(await ann.locks.unlock(target)).toEqual({ released: true });
    expect(await postEditors()).toEqual([null]);
    expect(await bob.locks.lock(target)).toMatchObject({ userId: 'bob', held: true });
  });

  it('frees a post whose editor stopped renewing for a minute', async () => {
    const { orgId, ann, bob, post, postEditors } = await setup();

    await ann.locks.lock(onPost(post.id));
    await withOrg(orgId, (tx) =>
      tx.execute(sql`update content_edit_locks set heartbeat_at = now() - interval '61 seconds'`),
    );

    expect(await postEditors()).toEqual([null]);
    expect(await bob.locks.lock(onPost(post.id))).toMatchObject({ userId: 'bob', held: true });
  });

  it("refuses another organisation's post and a member who can't edit posts or pages", async () => {
    const { orgId, post, page } = await setup();
    const stranger = clientAs(newOrg(), { userId: 'eve' });

    const viewer = clientAs(orgId, {
      userId: 'vic',
      permissions: [PERMISSIONS.view, PERMISSIONS.allAuthors],
    });

    await expect(stranger.locks.lock(onPost(post.id))).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(viewer.locks.lock(onPost(post.id))).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(
      viewer.locks.lock({ objectType: 'page', objectId: page.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('goes when its post or page is deleted', async () => {
    const { orgId, ann, post, page } = await setup();

    await ann.locks.lock(onPost(post.id));
    await ann.locks.lock({ objectType: 'page', objectId: page.id });
    await ann.posts.remove({ id: post.id });
    await ann.pages.remove({ id: page.id });

    const left = await withOrg(orgId, (tx) => tx.execute(sql`select 1 from content_edit_locks`));

    expect(left.rows).toEqual([]);
  });
});
