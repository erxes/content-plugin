import type * as Sdk from '@erxes/plugin-sdk';
import { describe, expect, it, vi } from 'vite-plus/test';
import type * as CoreModule from '#/core.ts';
import { portalApi, siteOnPortal } from '#/test/portal-api.ts';

vi.mock('#/core.ts', async (importOriginal) => {
  const { portalsStandIn } = await import('#/test/portals.ts');

  return {
    ...(await importOriginal<typeof CoreModule>()),
    core: { forOrg: () => ({ portals: portalsStandIn }) },
  };
});

vi.mock('@erxes/plugin-sdk', async (importOriginal) =>
  (await import('#/test/portals.ts')).sdkStandIn(await importOriginal<typeof Sdk>()),
);

const call = portalApi();

describe('an address on the website API', () => {
  it('still finds a published post by the slug it had, and answers the one it has', async () => {
    const { admin, site, token } = await siteOnPortal();

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Budget',
      slug: 'budget',
      status: 'published',
    });

    await admin.posts.update({ id: post.id, slug: 'state-budget' });

    await expect(call(token, '/posts/budget?by=slug')).resolves.toMatchObject({
      status: 200,
      body: { id: post.id, slug: 'state-budget' },
    });

    // The old address goes to the post that takes it now.
    const next = await admin.posts.create({
      websiteId: site.id,
      title: 'Budget',
      slug: 'budget',
      status: 'published',
    });

    await expect(call(token, '/posts/budget?by=slug')).resolves.toMatchObject({
      body: { id: next.id },
    });
  });

  it("forgets a draft's slugs, which nobody has a link to, and a deleted post's", async () => {
    const { admin, site, token } = await siteOnPortal();
    const post = await admin.posts.create({ websiteId: site.id, title: 'Draft', slug: 'first' });

    await admin.posts.update({ id: post.id, slug: 'second' });
    await admin.posts.update({ id: post.id, status: 'published' });
    await expect(call(token, '/posts/first?by=slug')).resolves.toMatchObject({ status: 404 });

    await admin.posts.update({ id: post.id, slug: 'third' });
    await admin.posts.remove({ id: post.id });
    await admin.posts.purge({ ids: [post.id] });
    await expect(call(token, '/posts/second?by=slug')).resolves.toMatchObject({ status: 404 });
  });

  it('gives each language its own slug and SEO text', async () => {
    const { admin, site, token } = await siteOnPortal();

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Budget',
      slug: 'budget',
      excerpt: 'All of it',
      status: 'published',
      translations: [{ language: 'mn', title: 'Төсөв', slug: 'tosov', seoTitle: 'Төсөв 2026' }],
    });

    await expect(call(token, '/posts/tosov?by=slug&language=mn')).resolves.toMatchObject({
      body: { id: post.id, slug: 'tosov', seoTitle: 'Төсөв 2026' },
    });
    // Its address in either language opens it in the one asked for.
    await expect(call(token, '/posts/tosov?by=slug')).resolves.toMatchObject({
      body: { slug: 'budget', seoTitle: 'Budget', seoDescription: 'All of it' },
    });
    await expect(admin.posts.get({ id: post.id, language: 'mn' })).resolves.toMatchObject({
      post: { slug: 'tosov', seoTitle: 'Төсөв 2026' },
    });

    // No other post opens at either.
    const other = await admin.posts.create({ websiteId: site.id, title: 'Other', slug: 'tosov' });

    expect(other.slug).toBe('tosov_2');
  });

  it('gives pages and categories SEO text, from their name and description without any', async () => {
    const { admin, site, token } = await siteOnPortal();

    const page = await admin.pages.create({
      websiteId: site.id,
      name: 'About',
      slug: 'about',
      description: 'Who we are',
      status: 'published',
      seoTitle: 'About our company',
      seoKeywords: ['company'],
    });

    const category = await admin.categories.create({ websiteId: site.id, name: 'News' });

    await expect(call(token, '/pages/about')).resolves.toMatchObject({
      body: {
        seoTitle: 'About our company',
        seoDescription: 'Who we are',
        seoKeywords: ['company'],
        seoImage: null,
      },
    });

    await admin.pages.update({ id: page.id, slug: 'company' });
    await admin.categories.update({
      id: category.id,
      slug: 'latest',
      seoDescription: 'Every day',
    });

    await expect(call(token, '/pages/about')).resolves.toMatchObject({ body: { slug: 'company' } });
    await expect(call(token, `/categories/${category.slug}`)).resolves.toMatchObject({
      body: { slug: 'latest', seoTitle: 'News', seoDescription: 'Every day' },
    });
  });

  it('keeps every address when the website gets another main language', async () => {
    const { admin, site, token } = await siteOnPortal();

    const [both, one] = await Promise.all([
      admin.posts.create({
        websiteId: site.id,
        title: 'Budget',
        slug: 'budget',
        status: 'published',
        translations: [{ language: 'mn', title: 'Төсөв', slug: 'tosov' }],
      }),
      admin.posts.create({
        websiteId: site.id,
        title: 'Plain',
        slug: 'plain',
        status: 'published',
        translations: [{ language: 'mn', title: 'Энгийн' }],
      }),
    ]);

    await admin.websites.update({ id: site.id, language: 'mn' });

    await expect(call(token, '/posts/budget?by=slug')).resolves.toMatchObject({
      body: { id: both.id, slug: 'tosov' },
    });
    await expect(call(token, '/posts/plain?by=slug')).resolves.toMatchObject({
      body: { id: one.id, slug: 'plain' },
    });
  });
});
