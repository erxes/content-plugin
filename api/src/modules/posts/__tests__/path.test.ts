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
});
