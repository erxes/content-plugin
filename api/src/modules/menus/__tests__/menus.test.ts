import { describe, expect, it } from 'vite-plus/test';
import { eq } from 'drizzle-orm';
import { withOrg } from '#/db/client.ts';
import { translations } from '#/db/schema/translations.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId);
  const site = await admin.websites.create({ name: 'Blog', languages: ['en', 'mn'] });

  return { orgId, admin, site };
};

describe('menus', () => {
  it('links to pages, posts and categories by id, slug or address', async () => {
    const { admin, site } = await setup();
    const page = await admin.pages.create({ websiteId: site.id, name: 'About us' });
    const post = await admin.posts.create({ websiteId: site.id, title: 'Hello world' });
    const category = await admin.categories.create({ websiteId: site.id, name: 'News' });

    await admin.menus.create({
      websiteId: site.id,
      kind: 'main',
      label: 'About',
      linkType: 'page',
      target: page.id,
      order: 1,
    });
    await admin.menus.create({
      websiteId: site.id,
      kind: 'main',
      label: 'Hello',
      linkType: 'post',
      target: 'hello-world',
      order: 2,
    });
    await admin.menus.create({
      websiteId: site.id,
      kind: 'main',
      label: 'News',
      linkType: 'category',
      target: '/category/news',
      order: 3,
    });
    await admin.menus.create({
      websiteId: site.id,
      kind: 'footer',
      label: 'Docs',
      url: 'https://docs.example.com',
    });

    const main = await admin.menus.list({ websiteId: site.id, kind: 'main' });

    expect(main.map((item) => item.url)).toEqual([
      '/about-us',
      `/posts/${post.id}`,
      '/category/news',
    ]);
    expect(main[2]?.linked).toMatchObject({ id: category.id });
    await expect(
      admin.menus.create({
        websiteId: site.id,
        kind: 'main',
        label: 'X',
        linkType: 'page',
        target: 'missing',
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('keeps an entry whose target was deleted, with no address', async () => {
    const { admin, site } = await setup();
    const page = await admin.pages.create({ websiteId: site.id, name: 'Gone' });

    await admin.menus.create({
      websiteId: site.id,
      kind: 'main',
      label: 'Gone',
      linkType: 'page',
      target: page.id,
    });
    await admin.pages.remove({ id: page.id });

    await expect(admin.menus.list({ websiteId: site.id })).resolves.toMatchObject([
      { url: '', linked: null },
    ]);
  });

  it('trashes an entry with its submenu, and deletes their translations with them for good', async () => {
    const { orgId, admin, site } = await setup();
    const parent = await admin.menus.create({ websiteId: site.id, kind: 'main', label: 'Top' });

    const child = await admin.menus.create({
      websiteId: site.id,
      kind: 'main',
      label: 'Child',
      parentId: parent.id,
      translations: [{ language: 'mn', title: 'Хүүхэд' }],
    });

    const left = () =>
      withOrg(orgId, (tx) =>
        tx.select().from(translations).where(eq(translations.objectId, child.id)),
      );

    await admin.menus.remove({ id: parent.id });

    await expect(admin.menus.list({ websiteId: site.id })).resolves.toEqual([]);
    await expect(left()).resolves.toHaveLength(1);

    await admin.trash.purge({ kind: 'menuItem', ids: [parent.id] });

    await expect(left()).resolves.toEqual([]);
  });
});
