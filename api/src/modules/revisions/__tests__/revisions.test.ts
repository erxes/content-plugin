import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS as P } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { postRevisions } from '#/db/schema/post-revisions.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

const setup = async () => {
  const orgId = newOrg();
  const editor = clientAs(orgId, { userId: 'editor' });
  const site = await editor.websites.create({ name: 'News', languages: ['en', 'mn'] });

  return { orgId, editor, site };
};

describe('post history', () => {
  it('keeps a version per save that changes the text, with who saved it and what changed', async () => {
    const { editor, site } = await setup();

    const post = await editor.posts.create({
      websiteId: site.id,
      title: 'Draft title',
      content: '<p>First</p>',
    });

    await editor.posts.update({ id: post.id, content: '<p>Second</p>' });
    await editor.posts.update({ id: post.id, title: 'Final title', seoTitle: 'SEO' });
    // Nothing in the text changed: no version.
    await editor.posts.update({ id: post.id, featured: true });

    const history = await editor.revisions.list({ postId: post.id });

    expect(history.map(({ userId, language, changed }) => ({ userId, language, changed }))).toEqual(
      [
        { userId: 'editor', language: 'en', changed: ['title', 'seoTitle'] },
        { userId: 'editor', language: 'en', changed: ['content'] },
        { userId: 'editor', language: 'en', changed: [] },
      ],
    );

    const [newest, middle, first] = history;

    await expect(editor.revisions.get({ id: middle?.id ?? '' })).resolves.toMatchObject({
      revision: { title: 'Draft title', content: '<p>Second</p>' },
      previous: { title: 'Draft title', content: '<p>First</p>' },
    });
    await expect(editor.revisions.get({ id: newest?.id ?? '' })).resolves.toMatchObject({
      revision: { title: 'Final title', seoTitle: 'SEO' },
    });
    await expect(editor.revisions.get({ id: first?.id ?? '' })).resolves.toMatchObject({
      previous: null,
    });
  });

  it('keeps each language apart', async () => {
    const { editor, site } = await setup();
    const post = await editor.posts.create({ websiteId: site.id, title: 'Weather' });

    await editor.posts.update({ id: post.id, language: 'mn', title: 'Цаг агаар' });
    await editor.posts.update({ id: post.id, language: 'mn', content: '<p>Бороо</p>' });

    const mn = await editor.revisions.list({ postId: post.id, language: 'mn' });
    const en = await editor.revisions.list({ postId: post.id });

    expect(mn.map((version) => version.changed)).toEqual([['content'], []]);
    expect(en).toHaveLength(1);
    await expect(editor.revisions.get({ id: mn[1]?.id ?? '' })).resolves.toMatchObject({
      revision: { language: 'mn', title: 'Цаг агаар', seoTitle: '' },
    });
  });

  it('keeps the text a post had before its history began, credited to no one', async () => {
    const { orgId, editor, site } = await setup();

    const post = await editor.posts.create({
      websiteId: site.id,
      title: 'Old',
      content: '<p>Before</p>',
    });

    // As a post written before versions were kept.
    await withOrg(orgId, (tx) => tx.delete(postRevisions));
    await editor.posts.update({ id: post.id, content: '<p>After</p>' });

    const history = await editor.revisions.list({ postId: post.id });

    expect(history.map(({ userId, changed }) => ({ userId, changed }))).toEqual([
      { userId: 'editor', changed: ['content'] },
      { userId: null, changed: [] },
    ]);
    // Dated when the post was last saved before the history began, not by the save that kept it.
    expect(history[1]?.createdAt).toEqual(post.updatedAt);
  });

  it("shows a writer only their own posts' history", async () => {
    const { orgId, editor, site } = await setup();
    const post = await editor.posts.create({ websiteId: site.id, title: 'Editor only' });
    const writer = clientAs(orgId, { userId: 'writer', permissions: [P.view, P.edit, P.submit] });
    const [version] = await editor.revisions.list({ postId: post.id });

    await expect(writer.revisions.list({ postId: post.id })).rejects.toMatchObject({ status: 403 });
    await expect(writer.revisions.get({ id: version?.id ?? '' })).rejects.toMatchObject({
      status: 403,
    });
  });
});
