import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vite-plus/test';
import { withOrg } from '#/db/client.ts';
import { purgeTrash } from '#/modules/trash/purge.ts';
import { clientAs, websiteWithEvents } from '#/test/clients.ts';

describe('unsaved text', () => {
  it('waits for its writer alone, and leaves the post as it was', async () => {
    const { orgId, admin, site } = await websiteWithEvents();
    const post = await admin.posts.create({ websiteId: site.id, title: 'Budget' });

    const editor = {
      websiteId: site.id,
      objectType: 'post' as const,
      objectId: post.id,
      language: 'en',
    };

    await expect(admin.autosaves.get(editor)).resolves.toBeNull();
    await admin.autosaves.save({ ...editor, key: post.id, data: { title: 'Bud' } });
    await admin.autosaves.save({ ...editor, key: post.id, data: { title: 'Budget 2026' } });

    await expect(admin.autosaves.get(editor)).resolves.toMatchObject({
      key: post.id,
      data: { title: 'Budget 2026' },
    });
    await expect(admin.autosaves.get({ ...editor, language: 'mn' })).resolves.toBeNull();
    await expect(clientAs(orgId, { userId: 'bob' }).autosaves.get(editor)).resolves.toBeNull();
    await expect(admin.posts.get({ id: post.id })).resolves.toMatchObject({
      post: { title: 'Budget' },
    });

    await admin.autosaves.discard({ objectType: 'post', key: post.id, language: 'en' });
    await expect(admin.autosaves.get(editor)).resolves.toBeNull();
  });

  it('keeps two new posts apart, and forgets what nobody came back to in 30 days', async () => {
    const { orgId, admin, site } = await websiteWithEvents();

    const editor = {
      websiteId: site.id,
      objectType: 'post' as const,
      objectId: null,
      language: 'en',
    };

    await admin.autosaves.save({ ...editor, key: 'new-1', data: { title: 'One' } });
    await admin.autosaves.save({ ...editor, key: 'new-2', data: { title: 'Two' } });

    await expect(admin.autosaves.get(editor)).resolves.toMatchObject({ key: 'new-2' });

    await withOrg(orgId, (tx) =>
      tx.execute(sql`update content_autosaves set updated_at = now() - interval '31 days'
        where key = 'new-2'`),
    );
    await purgeTrash(orgId);

    await expect(admin.autosaves.get(editor)).resolves.toMatchObject({ key: 'new-1' });
  });

  it('is refused to a member who may not work on the post', async () => {
    const { orgId, admin, site } = await websiteWithEvents();
    const post = await admin.posts.create({ websiteId: site.id, title: 'Budget' });
    const writer = clientAs(orgId, { userId: 'bob', permissions: ['content.post.view'] });

    await expect(
      writer.autosaves.save({
        websiteId: site.id,
        objectType: 'post',
        objectId: post.id,
        language: 'en',
        key: post.id,
        data: {},
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
