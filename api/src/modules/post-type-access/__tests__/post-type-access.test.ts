import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS as P } from '#/core.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

const EDITOR = 'video-editor';

/** A website with Videos and Events, and a post of each and a plain one, all by the admin. */
const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin' });
  const editor = clientAs(orgId, { userId: EDITOR });
  const site = await admin.websites.create({ name: 'News' });

  const type = (code: string, label: string) =>
    admin.postTypes.create({ websiteId: site.id, code, label, pluralLabel: `${label}s` });

  const video = await type('video', 'Video');
  const event = await type('event', 'Event');

  const post = (title: string, code?: string) =>
    admin.posts.create({ websiteId: site.id, title, type: code, status: 'published' });

  const limit = (typeIds: string[]) =>
    admin.postTypeAccess.set({ websiteId: site.id, userId: EDITOR, typeIds });

  return {
    orgId,
    admin,
    editor,
    site,
    video,
    event,
    limit,
    posts: {
      video: await post('Launch video', 'video'),
      event: await post('Open day', 'event'),
      plain: await post('Morning news'),
    },
  };
};

const FORBIDDEN = { status: 403 };

describe('post type access', () => {
  it('lets a limited member create, read, change and delete posts of their type', async () => {
    const { editor, site, video, limit } = await setup();

    await limit([video.id]);

    const created = await editor.posts.create({
      websiteId: site.id,
      title: 'Teaser',
      type: 'video',
    });

    await editor.posts.update({ id: created.id, title: 'Trailer' });

    await expect(editor.posts.get({ id: created.id })).resolves.toMatchObject({
      post: { title: 'Trailer', type: video.id },
    });

    await editor.posts.remove({ id: created.id });

    const trashed = await editor.posts.list({ websiteId: site.id, trashed: true });

    expect(trashed.posts.map((post) => post.id)).toEqual([created.id]);
  });

  it('hides every other type from them, whatever they do', async () => {
    const { admin, editor, site, video, limit, posts } = await setup();
    const { id } = posts.event;

    await limit([video.id]);
    await admin.posts.remove({ id: posts.plain.id });

    const listed = await editor.posts.list({ websiteId: site.id });
    const trashed = await editor.posts.list({ websiteId: site.id, trashed: true });
    const types = await editor.postTypes.list({ websiteId: site.id });
    const overview = await editor.overview.get({ websiteId: site.id });

    expect(listed.posts.map((post) => post.title)).toEqual(['Launch video']);
    expect(trashed.totalCount).toBe(0);
    expect(types.map((type) => type.code)).toEqual(['video']);
    expect(overview.published.current).toBe(1);

    await expect(editor.posts.get({ id })).rejects.toMatchObject(FORBIDDEN);
    await expect(editor.posts.update({ id, title: 'Mine' })).rejects.toMatchObject(FORBIDDEN);
    await expect(editor.posts.remove({ id })).rejects.toMatchObject(FORBIDDEN);
    await expect(editor.posts.duplicate({ id })).rejects.toMatchObject(FORBIDDEN);
    await expect(editor.posts.restore({ ids: [posts.plain.id] })).rejects.toMatchObject(FORBIDDEN);
    await expect(
      editor.posts.setStatus({ ids: [posts.video.id, id], status: 'draft' }),
    ).rejects.toMatchObject(FORBIDDEN);
    await expect(
      editor.translations.list({ objectType: 'post', objectId: id }),
    ).rejects.toMatchObject(FORBIDDEN);
    await expect(editor.postTypes.get({ id: posts.event.type })).rejects.toMatchObject(FORBIDDEN);
  });

  it('refuses a new post of another type, and moving a post to one', async () => {
    const { editor, site, video, limit, posts } = await setup();

    await limit([video.id]);

    // Without a type it is a plain post.
    await expect(editor.posts.create({ websiteId: site.id, title: 'Plain' })).rejects.toMatchObject(
      FORBIDDEN,
    );
    await expect(
      editor.posts.create({ websiteId: site.id, title: 'Fair', type: 'event' }),
    ).rejects.toMatchObject(FORBIDDEN);
    await expect(editor.posts.update({ id: posts.video.id, type: 'event' })).rejects.toMatchObject(
      FORBIDDEN,
    );
  });

  it('holds for their own posts too, and for several types with plain posts among them', async () => {
    const { editor, site, video, event, limit } = await setup();
    const own = await editor.posts.create({ websiteId: site.id, title: 'My event', type: 'event' });

    await limit(['post', video.id]);

    const listed = await editor.posts.list({ websiteId: site.id });

    expect(listed.posts.map((post) => post.title).toSorted()).toEqual([
      'Launch video',
      'Morning news',
    ]);
    await expect(editor.posts.get({ id: own.id })).rejects.toMatchObject(FORBIDDEN);
    await expect(editor.postTypeAccess.mine({ websiteId: site.id })).resolves.toEqual({
      typeIds: ['post', video.id],
    });

    await limit([event.id]);

    await expect(editor.posts.get({ id: own.id })).resolves.toMatchObject({ post: { id: own.id } });
  });

  it("leaves the member's role in charge of what they may do", async () => {
    const { orgId, admin, site, video, posts } = await setup();

    const writer = clientAs(orgId, {
      userId: 'writer',
      permissions: [P.view, P.submit, P.edit, P.allLanguages],
    });

    await admin.postTypeAccess.set({ websiteId: site.id, userId: 'writer', typeIds: [video.id] });

    const draft = await writer.posts.create({ websiteId: site.id, title: 'Clip', type: 'video' });

    expect(draft.status).toBe('draft');
    await expect(writer.posts.remove({ id: draft.id })).rejects.toMatchObject(FORBIDDEN);
    await expect(writer.posts.get({ id: posts.video.id })).rejects.toMatchObject(FORBIDDEN);
    await expect(
      writer.postTypeAccess.set({ websiteId: site.id, userId: 'writer', typeIds: [] }),
    ).rejects.toMatchObject(FORBIDDEN);
    await expect(writer.postTypeAccess.list({ websiteId: site.id })).rejects.toMatchObject(
      FORBIDDEN,
    );
  });

  it('is lifted by an empty list, and never applies to an owner', async () => {
    const { orgId, admin, editor, site, video, limit } = await setup();
    const owner = clientAs(orgId, { userId: 'boss', role: 'owner' });

    await limit([video.id]);
    await admin.postTypeAccess.set({ websiteId: site.id, userId: 'boss', typeIds: [video.id] });

    await expect(owner.posts.list({ websiteId: site.id })).resolves.toMatchObject({
      totalCount: 3,
    });
    await expect(owner.postTypeAccess.mine({ websiteId: site.id })).resolves.toEqual({
      typeIds: null,
    });

    await limit([]);

    await expect(editor.posts.list({ websiteId: site.id })).resolves.toMatchObject({
      totalCount: 3,
    });
  });

  it('keeps a member limited when their only type is deleted', async () => {
    const { admin, editor, site, limit } = await setup();

    const podcast = await admin.postTypes.create({
      websiteId: site.id,
      code: 'podcast',
      label: 'Podcast',
      pluralLabel: 'Podcasts',
    });

    await limit([podcast.id]);
    await admin.postTypes.remove({ id: podcast.id });

    await expect(admin.postTypeAccess.list({ websiteId: site.id })).resolves.toEqual([
      { userId: EDITOR, typeIds: [] },
    ]);
    await expect(editor.posts.list({ websiteId: site.id })).resolves.toMatchObject({
      totalCount: 0,
    });
  });

  it("keeps a category's pins of other types when a limited member pins their own", async () => {
    const { admin, editor, site, video, limit, posts } = await setup();
    const top = await admin.categories.create({ websiteId: site.id, name: 'Top' });

    await admin.posts.changeTerms({
      ids: [posts.video.id, posts.event.id],
      addCategoryIds: [top.id],
    });

    await admin.categoryPins.set({ id: top.id, postIds: [posts.event.id] });
    await limit([video.id]);

    await expect(editor.categoryPins.get({ id: top.id })).resolves.toEqual([]);
    await expect(
      editor.categoryPins.set({ id: top.id, postIds: [posts.video.id] }),
    ).resolves.toMatchObject([{ id: posts.video.id }]);
    await expect(admin.categoryPins.get({ id: top.id })).resolves.toMatchObject([
      { id: posts.video.id },
      { id: posts.event.id },
    ]);
  });

  it("refuses another website's type, and another organisation sees no limit", async () => {
    const { admin, site, video, limit } = await setup();
    const other = await admin.websites.create({ name: 'Other' });

    await limit([video.id]);

    await expect(
      admin.postTypeAccess.set({ websiteId: other.id, userId: EDITOR, typeIds: [video.id] }),
    ).rejects.toMatchObject({ status: 400 });

    const stranger = clientAs(newOrg(), { userId: 'admin' });

    await expect(stranger.postTypeAccess.list({ websiteId: site.id })).rejects.toMatchObject({
      status: 404,
    });
  });
});
