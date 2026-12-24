import { describe, expect, it } from 'vite-plus/test';
import { clientAs, newOrg } from '#/test/clients.ts';

describe('posts publicUrl', () => {
  it("is the published post's address on the website, by its URL settings", async () => {
    const admin = clientAs(newOrg(), { userId: 'admin' });
    const site = await admin.websites.create({ name: 'News', languages: ['en'] });

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Opening hours',
      status: 'draft',
    });

    // No address yet, and a draft has none either.
    expect((await admin.posts.get({ id: post.id })).publicUrl).toBeNull();

    await admin.websites.update({
      id: site.id,
      publicUrl: 'news.mn/',
      postUrlPrefix: 'blog',
      postUrlField: 'slug',
    });

    expect((await admin.posts.get({ id: post.id })).publicUrl).toBeNull();

    await admin.posts.setStatus({ ids: [post.id], status: 'published' });

    expect((await admin.posts.get({ id: post.id })).publicUrl).toBe(
      'https://news.mn/blog/opening-hours',
    );
    // The list gives each row the same address, for its Open on site button.
    expect((await admin.posts.list({ websiteId: site.id })).posts).toMatchObject([
      { id: post.id, publicUrl: 'https://news.mn/blog/opening-hours' },
    ]);
  });

  it('puts the language read in where the prefix has {language}', async () => {
    const admin = clientAs(newOrg(), { userId: 'admin' });

    const site = await admin.websites.create({
      name: 'News',
      language: 'mn',
      languages: ['mn', 'en'],
    });

    await admin.websites.update({
      id: site.id,
      publicUrl: 'https://news.mn',
      postUrlPrefix: '/{language}/article',
      postUrlField: 'slug',
    });

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Opening hours',
      status: 'published',
    });

    expect((await admin.posts.get({ id: post.id })).publicUrl).toBe(
      'https://news.mn/mn/article/opening-hours',
    );
    expect((await admin.posts.get({ id: post.id, language: 'en' })).publicUrl).toBe(
      'https://news.mn/en/article/opening-hours',
    );
    expect((await admin.posts.list({ websiteId: site.id, language: 'en' })).posts).toMatchObject([
      { id: post.id, publicUrl: 'https://news.mn/en/article/opening-hours' },
    ]);
  });

  it("uses the website's own name for a language where it has one", async () => {
    const admin = clientAs(newOrg(), { userId: 'admin' });

    const site = await admin.websites.create({
      name: 'News',
      language: 'mn',
      languages: ['mn', 'en', 'zh-cn', 'zh_cn'],
    });

    // An empty name is dropped, so English keeps its code.
    const updated = await admin.websites.update({
      id: site.id,
      publicUrl: 'https://news.mn',
      postUrlPrefix: '/{language}/article',
      postUrlField: 'slug',
      languagePaths: { 'zh-cn': 'cn', zh_cn: 'cn', en: ' ' },
    });

    expect(updated.languagePaths).toEqual({ 'zh-cn': 'cn', zh_cn: 'cn' });

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Opening hours',
      status: 'published',
    });

    expect((await admin.posts.get({ id: post.id, language: 'zh-cn' })).publicUrl).toBe(
      'https://news.mn/cn/article/opening-hours',
    );
    expect((await admin.posts.get({ id: post.id, language: 'zh_cn' })).publicUrl).toBe(
      'https://news.mn/cn/article/opening-hours',
    );
    expect((await admin.posts.get({ id: post.id, language: 'en' })).publicUrl).toBe(
      'https://news.mn/en/article/opening-hours',
    );
    await expect(
      admin.websites.update({ id: site.id, languagePaths: { en: 'e/n' } }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
});
