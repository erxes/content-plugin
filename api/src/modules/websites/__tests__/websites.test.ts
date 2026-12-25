import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

describe('websites', () => {
  it('creates, lists, updates and deletes a website', async () => {
    const client = clientAs(newOrg());

    const site = await client.websites.create({
      name: 'News',
      languages: ['en', 'mn'],
      language: 'mn',
    });

    expect(site).toMatchObject({ name: 'News', language: 'mn', languages: ['mn', 'en'] });
    expect(site).not.toHaveProperty('orgId');

    await expect(
      client.websites.update({ id: site.id, postUrlPrefix: 'blog/', postUrlField: 'slug' }),
    ).resolves.toMatchObject({ postUrlPrefix: '/blog', postUrlField: 'slug' });
    // The post list loads as members scroll, 30 to a page once paged, and a new post starts with no dateline, until set.
    expect(site).toMatchObject({
      postListPaging: 'scroll',
      postListPerPage: 30,
      postDateline: '',
    });
    await expect(
      client.websites.update({
        id: site.id,
        postListPaging: 'pages',
        postListPerPage: 50,
        postDateline: '  Улаанбаатар, {date} /МОНЦАМЭ/.  ',
      }),
    ).resolves.toMatchObject({
      postListPaging: 'pages',
      postListPerPage: 50,
      postDateline: 'Улаанбаатар, {date} /МОНЦАМЭ/.',
    });
    await expect(
      client.websites.update({ id: site.id, postListPerPage: 500 }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(client.websites.list()).resolves.toMatchObject([{ id: site.id, canOpen: true }]);
    await expect(client.websites.remove({ id: site.id })).resolves.toEqual({ id: site.id });
    await expect(client.websites.list()).resolves.toEqual([]);
  });

  it('checks Mongolian spelling until it is turned off, for that website alone', async () => {
    const client = clientAs(newOrg());
    const site = await client.websites.create({ name: 'News' });
    const other = await client.websites.create({ name: 'Sport' });

    expect(site.spellCheck).toBe(true);
    await client.websites.update({ id: site.id, spellCheck: false });

    await expect(client.websites.get({ id: site.id })).resolves.toMatchObject({
      spellCheck: false,
    });
    await expect(client.websites.get({ id: other.id })).resolves.toMatchObject({
      spellCheck: true,
    });
  });

  it('keeps the short title and the SEO keywords', async () => {
    const client = clientAs(newOrg());
    const site = await client.websites.create({ name: 'News' });

    expect(site).toMatchObject({ shortTitle: '', metaKeywords: [] });

    await client.websites.update({
      id: site.id,
      shortTitle: '  News  ',
      metaKeywords: [' news ', 'Mongolia'],
    });

    await expect(client.websites.get({ id: site.id })).resolves.toMatchObject({
      shortTitle: 'News',
      metaKeywords: ['news', 'Mongolia'],
    });
    await expect(
      client.websites.update({ id: site.id, shortTitle: 'x'.repeat(101) }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(client.websites.update({ id: site.id, metaKeywords: [''] })).rejects.toMatchObject(
      { status: 400 },
    );
  });

  it("never shows another organisation's website", async () => {
    const site = await clientAs(newOrg()).websites.create({ name: 'Ours' });
    const other = clientAs(newOrg());

    await expect(other.websites.list()).resolves.toEqual([]);
    await expect(other.websites.get({ id: site.id })).rejects.toMatchObject({ status: 404 });
    await expect(other.websites.remove({ id: site.id })).rejects.toMatchObject({ status: 404 });
  });

  it('lets only assigned members and owners open an assigned website', async () => {
    const orgId = newOrg();
    const admin = clientAs(orgId);

    const site = await admin.websites.create({
      name: 'Private',
      accessPolicy: 'assigned',
      memberIds: ['editor'],
    });

    const outsider = clientAs(orgId, { userId: 'outsider' });

    await expect(outsider.websites.list()).resolves.toMatchObject([
      { id: site.id, canOpen: false },
    ]);
    await expect(outsider.websites.get({ id: site.id })).rejects.toMatchObject({ status: 403 });
    await expect(
      clientAs(orgId, { userId: 'editor' }).websites.get({ id: site.id }),
    ).resolves.toMatchObject({ id: site.id });
    await expect(
      clientAs(orgId, {
        userId: 'boss',
        role: 'owner',
        permissions: [PERMISSIONS.view],
      }).websites.get({ id: site.id }),
    ).resolves.toMatchObject({ id: site.id });
  });

  it('needs website.manage to change websites', async () => {
    const orgId = newOrg();
    const site = await clientAs(orgId).websites.create({ name: 'Blog' });
    const viewer = clientAs(orgId, { permissions: [PERMISSIONS.view] });

    await expect(viewer.websites.create({ name: 'Nope' })).rejects.toMatchObject({ status: 403 });
    await expect(
      viewer.websites.update({ id: site.id, postReactions: ['like'] }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(clientAs(orgId).websites.get({ id: site.id })).resolves.toMatchObject({
      postReactions: [],
    });
  });

  it('moves the content when the default language changes', async () => {
    const client = clientAs(newOrg());

    const site = await client.websites.create({
      name: 'Bilingual',
      language: 'en',
      languages: ['mn'],
    });

    const post = await client.posts.create({
      websiteId: site.id,
      title: 'Hello',
      content: '<p>English</p>',
    });

    await client.posts.update({
      id: post.id,
      language: 'mn',
      title: 'Сайн уу',
      content: '<p>Монгол</p>',
    });
    await client.websites.update({ id: site.id, language: 'mn' });

    const inMn = await client.posts.get({ id: post.id, language: 'mn' });
    const inEn = await client.posts.get({ id: post.id, language: 'en' });

    expect(inMn.post).toMatchObject({ title: 'Сайн уу', content: '<p>Монгол</p>' });
    expect(inEn.post).toMatchObject({
      title: 'Hello',
      content: '<p>English</p>',
      translated: true,
    });
    expect(inEn.translations.map((t) => t.language)).toEqual(['en']);
  });
});
