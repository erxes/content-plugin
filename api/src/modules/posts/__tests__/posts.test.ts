import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

const P = PERMISSIONS;

const setup = async (languages = ['en']) => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin' });
  const site = await admin.websites.create({ name: 'News', kind: 'news', languages });

  return { orgId, admin, site };
};

describe('posts', () => {
  it('numbers posts per website and keeps slugs unique, Mongolian included', async () => {
    const { admin, site } = await setup();
    const first = await admin.posts.create({ websiteId: site.id, title: 'Шинэ мэдээ' });
    const second = await admin.posts.create({ websiteId: site.id, title: 'Шинэ мэдээ' });

    expect(first).toMatchObject({ number: 1, slug: 'shine-medee', authorId: 'admin' });
    expect(second).toMatchObject({ number: 2, slug: 'shine-medee_2' });

    const list = await admin.posts.list({
      websiteId: site.id,
      sortField: 'number',
      sortDirection: 'asc',
    });

    expect(list.posts.map((post) => post.number)).toEqual([1, 2]);
    expect(list.totalCount).toBe(2);
  });

  it('takes the excerpt from the content when none is given', async () => {
    const { admin, site } = await setup();

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Long',
      content: `<p>${'word '.repeat(40)}</p>`,
    });

    expect(post.excerpt).toHaveLength(103);
    expect(post.excerpt.endsWith('...')).toBe(true);
  });

  it('takes the excerpt as a reader sees the text, however deep the HTML nests', async () => {
    const { admin, site } = await setup();

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Nested',
      content: `<h2>Tender</h2><p>Bids &amp; <a href="https://x.mn">offers</a></p><img src="/a.png" alt="map"><script>track()</script><ul><li>One</li><li>Two</li></ul>`,
    });

    expect(post.excerpt).toBe('Tender Bids & offers One Two');

    const deep = await admin.posts.create({
      websiteId: site.id,
      title: 'Deep',
      content: `${'<div><span>'.repeat(50_000)}Deep text`,
    });

    expect(deep.excerpt).toBe('Deep text');
  });

  it('publishes or holds a new post by what the writer may do', async () => {
    const { orgId, site } = await setup();
    const journalist = clientAs(orgId, { permissions: [P.view, P.publish, P.allLanguages] });
    const reviewer = clientAs(orgId, { permissions: [P.view, P.submit, P.allLanguages] });
    const editor = clientAs(orgId, { permissions: [P.view, P.publish, P.approve, P.allLanguages] });

    await expect(
      journalist.posts.create({ websiteId: site.id, title: 'A', status: 'scheduled' }),
    ).resolves.toMatchObject({ status: 'published' });
    await expect(
      reviewer.posts.create({ websiteId: site.id, title: 'B', status: 'published' }),
    ).resolves.toMatchObject({ status: 'draft', publishedAt: null });
    await expect(
      editor.posts.create({ websiteId: site.id, title: 'C', status: 'draft' }),
    ).resolves.toMatchObject({ status: 'draft' });
    await expect(
      clientAs(orgId, { permissions: [P.view] }).posts.create({ websiteId: site.id, title: 'D' }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('lets a writer who publishes keep a draft, send it for review or publish it', async () => {
    const { orgId, site } = await setup();

    const journalist = clientAs(orgId, {
      permissions: [P.view, P.publish, P.edit, P.allLanguages],
    });

    const draft = await journalist.posts.create({
      websiteId: site.id,
      title: 'Later',
      status: 'draft',
    });

    expect(draft).toMatchObject({ status: 'draft', publishedAt: null });
    expect((await journalist.reviews.request({ id: draft.id })).reviewRequestedAt).toBeInstanceOf(
      Date,
    );
    await expect(
      journalist.posts.update({ id: draft.id, status: 'scheduled' }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      journalist.posts.update({ id: draft.id, status: 'published' }),
    ).resolves.toMatchObject({ status: 'published', reviewRequestedAt: null });
    await expect(
      journalist.posts.update({ id: draft.id, status: 'archived' }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('lets an editor pick the author, or none', async () => {
    const { orgId, site } = await setup();
    const owner = clientAs(orgId, { userId: 'owner', role: 'owner' });

    const journalist = clientAs(orgId, {
      userId: 'journalist',
      permissions: [P.view, P.publish, P.edit, P.allLanguages],
    });

    // An editor writes it for the journalist, who then sees it as theirs.
    const credited = await owner.posts.create({
      websiteId: site.id,
      title: 'For you',
      status: 'draft',
      authorId: 'journalist',
    });

    expect(credited).toMatchObject({ authorKind: 'member', authorId: 'journalist' });
    await expect(journalist.posts.get({ id: credited.id })).resolves.toMatchObject({
      post: { id: credited.id },
    });
    await expect(
      journalist.posts.create({ websiteId: site.id, title: 'Theirs', authorId: 'owner' }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      journalist.posts.update({ id: credited.id, authorId: 'owner' }),
    ).rejects.toMatchObject({ status: 403 });

    // An editor publishes a post with no author; a writer can't take theirs off.
    await expect(
      owner.posts.create({
        websiteId: site.id,
        title: 'Editorial',
        status: 'published',
        authorId: null,
      }),
    ).resolves.toMatchObject({ status: 'published', authorId: null });
    await expect(
      journalist.posts.update({ id: credited.id, authorId: null }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      owner.posts.update({ id: credited.id, status: 'published', authorId: null }),
    ).resolves.toMatchObject({ status: 'published', authorId: null, authorName: null });

    // An old site's post with no author goes live as it is.
    const orphan = await owner.posts.import({
      id: crypto.randomUUID(),
      websiteId: site.id,
      title: 'Nobody',
      slug: 'nobody',
      createdAt: '2021-03-04T05:06:07.000Z',
    });

    await expect(
      owner.posts.setStatus({ ids: [orphan.id], status: 'published' }),
    ).resolves.toBeDefined();
    await expect(owner.posts.get({ id: orphan.id })).resolves.toMatchObject({
      post: { status: 'published', authorId: null },
    });
  });

  it('needs approve to publish and edit to change', async () => {
    const { orgId, admin, site } = await setup();
    const post = await admin.posts.create({ websiteId: site.id, title: 'Draft', status: 'draft' });
    const editor = clientAs(orgId, { permissions: [P.view, P.edit, P.allAuthors, P.allLanguages] });

    await expect(editor.posts.update({ id: post.id, title: 'Better' })).resolves.toMatchObject({
      title: 'Better',
    });
    await expect(editor.posts.update({ id: post.id, status: 'published' })).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      editor.posts.setStatus({ ids: [post.id], status: 'scheduled' }),
    ).rejects.toMatchObject({ status: 403 });

    await admin.posts.setStatus({ ids: [post.id], status: 'published' });

    expect((await admin.posts.get({ id: post.id })).post.publishedAt).toBeInstanceOf(Date);
  });

  it('limits members without all_authors to their own posts', async () => {
    const { orgId, admin, site } = await setup();
    const theirs = await admin.posts.create({ websiteId: site.id, title: 'Theirs' });

    const writer = clientAs(orgId, {
      userId: 'writer',
      permissions: [P.view, P.publish, P.edit, P.delete, P.allLanguages],
    });

    const mine = await writer.posts.create({ websiteId: site.id, title: 'Mine' });

    await expect(writer.posts.list({ websiteId: site.id })).resolves.toMatchObject({
      posts: [{ id: mine.id }],
      totalCount: 1,
    });
    await expect(writer.posts.get({ id: theirs.id })).rejects.toMatchObject({ status: 403 });
    await expect(writer.posts.remove({ id: theirs.id })).rejects.toMatchObject({ status: 403 });
    await expect(writer.posts.removeMany({ ids: [mine.id, theirs.id] })).rejects.toMatchObject({
      status: 403,
    });
    await expect(admin.posts.list({ websiteId: site.id })).resolves.toMatchObject({
      totalCount: 2,
    });
  });

  it('refuses categories and tags from another website', async () => {
    const { admin, site } = await setup();
    const other = await admin.websites.create({ name: 'Other' });
    const foreign = await admin.categories.create({ websiteId: other.id, name: 'Elsewhere' });

    await expect(
      admin.posts.create({ websiteId: site.id, title: 'X', categoryIds: [foreign.id] }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('keeps each language as a translation and searches it', async () => {
    const { admin, site } = await setup(['en', 'mn']);

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Weather',
      content: 'Sunny',
    });

    await admin.posts.update({
      id: post.id,
      language: 'mn',
      title: 'Цаг агаар',
      content: 'Нартай',
    });

    const mn = await admin.posts.list({ websiteId: site.id, language: 'mn' });
    const en = await admin.posts.get({ id: post.id });

    expect(mn.posts).toMatchObject([{ title: 'Цаг агаар', content: 'Нартай', translated: true }]);
    expect(en.post).toMatchObject({ title: 'Weather', content: 'Sunny' });
    expect(en.translations).toMatchObject([{ language: 'mn', title: 'Цаг агаар' }]);
    await expect(
      admin.posts.list({ websiteId: site.id, language: 'mn', search: 'нартай' }),
    ).resolves.toMatchObject({ totalCount: 1 });
    // The default language searches the post's own text, not its translations.
    await expect(
      admin.posts.list({ websiteId: site.id, language: 'en', search: 'sunny' }),
    ).resolves.toMatchObject({ totalCount: 1 });
    await expect(
      admin.posts.list({ websiteId: site.id, language: 'en', search: 'нартай' }),
    ).resolves.toMatchObject({ totalCount: 0 });
    await expect(admin.posts.list({ websiteId: site.id, language: 'de' })).rejects.toMatchObject({
      status: 400,
    });
  });

  it('limits a member to the languages they may write in', async () => {
    const { orgId, admin, site } = await setup(['en', 'mn']);
    const post = await admin.posts.create({ websiteId: site.id, title: 'Hello' });

    const mnOnly = clientAs(orgId, {
      permissions: [P.view, P.edit, P.allAuthors, 'content.language.mn'],
    });

    await expect(mnOnly.posts.list({ websiteId: site.id })).resolves.toMatchObject({
      language: 'mn',
    });
    await expect(mnOnly.posts.update({ id: post.id, title: 'Hi' })).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      mnOnly.posts.update({ id: post.id, language: 'mn', title: 'Сайн уу' }),
    ).resolves.toMatchObject({ title: 'Hello' });
  });

  it('duplicates a post as a draft with its translations', async () => {
    const { admin, site } = await setup(['en', 'mn']);

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Original',
      featured: true,
      translations: [{ language: 'mn', title: 'Эх' }],
    });

    const copy = await admin.posts.duplicate({ id: post.id });

    expect(copy).toMatchObject({
      title: 'Original (Copy)',
      status: 'draft',
      featured: false,
      number: 2,
    });
    await expect(
      admin.translations.list({ objectType: 'post', objectId: copy.id }),
    ).resolves.toMatchObject([{ language: 'mn', title: 'Эх (Copy)' }]);
  });

  it('features, deletes and bulk deletes', async () => {
    const { admin, site } = await setup();
    const a = await admin.posts.create({ websiteId: site.id, title: 'A' });
    const b = await admin.posts.create({ websiteId: site.id, title: 'B' });

    await expect(admin.posts.toggleFeatured({ id: a.id })).resolves.toMatchObject({
      featured: true,
    });
    await expect(admin.posts.list({ websiteId: site.id, featured: true })).resolves.toMatchObject({
      totalCount: 1,
    });
    await expect(admin.posts.removeMany({ ids: [a.id, 'missing'] })).rejects.toMatchObject({
      status: 404,
    });
    await expect(admin.posts.removeMany({ ids: [a.id, b.id] })).resolves.toEqual({
      deletedCount: 2,
    });
    await expect(admin.posts.list({ websiteId: site.id })).resolves.toMatchObject({
      totalCount: 0,
    });
  });

  it('files posts under the website’s own post types', async () => {
    const { admin, site } = await setup();

    const type = await admin.postTypes.create({
      websiteId: site.id,
      code: 'event',
      label: 'Event',
      pluralLabel: 'Events',
    });

    await admin.posts.create({ websiteId: site.id, title: 'Concert', type: 'event' });
    await admin.posts.create({ websiteId: site.id, title: 'Plain' });

    await expect(admin.posts.list({ websiteId: site.id, type: 'event' })).resolves.toMatchObject({
      posts: [{ title: 'Concert', type: type.id }],
    });
    await expect(admin.postTypes.remove({ id: type.id })).rejects.toMatchObject({
      code: 'POST_TYPE_IN_USE',
    });
    await expect(
      admin.postTypes.create({ websiteId: site.id, code: 'event', label: 'E', pluralLabel: 'E' }),
    ).rejects.toMatchObject({ code: 'POST_TYPE_CODE_TAKEN', status: 409 });
    await expect(
      admin.postTypes.create({ websiteId: site.id, code: 'page', label: 'P', pluralLabel: 'P' }),
    ).rejects.toMatchObject({ status: 400 });
  });
});
