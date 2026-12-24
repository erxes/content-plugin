import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

const P = PERMISSIONS;

/** Core's condition group as the filter bar sends it. */
const filter = (...rules: object[]) => JSON.stringify({ match: 'all', rules });

const anyOf = (...rules: object[]) => JSON.stringify({ match: 'any', rules });

const setup = async (languages = ['en']) => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin' });
  const site = await admin.websites.create({ name: 'News', domain: 'news.mn', languages });

  return { orgId, admin, site };
};

describe("the lists' filter bar", () => {
  it('narrows posts by status, tag, featured, date and title', async () => {
    const { admin, site } = await setup();
    const tag = await admin.tags.create({ websiteId: site.id, name: 'Sport' });

    const sport = await admin.posts.create({
      websiteId: site.id,
      title: 'Match report',
      status: 'published',
      tagIds: [tag.id],
    });

    const draft = await admin.posts.create({
      websiteId: site.id,
      title: 'Draft notes',
      status: 'draft',
    });

    await admin.posts.toggleFeatured({ id: draft.id });

    const ids = async (text: string) =>
      (await admin.posts.list({ websiteId: site.id, filter: text })).posts.map((post) => post.id);

    await expect(
      ids(filter({ path: 'subject.status', op: 'eq', value: 'published' })),
    ).resolves.toEqual([sport.id]);
    await expect(
      ids(filter({ path: 'subject.tagIds', op: 'in', value: [tag.id] })),
    ).resolves.toEqual([sport.id]);
    await expect(ids(filter({ path: 'subject.featured', op: 'eq', value: true }))).resolves.toEqual(
      [draft.id],
    );
    await expect(
      ids(filter({ path: 'subject.title', op: 'contains', value: 'notes' })),
    ).resolves.toEqual([draft.id]);
    await expect(
      ids(filter({ path: 'subject.createdAt', op: 'within_last', value: { amount: 1 } })),
    ).resolves.toHaveLength(2);
    await expect(
      ids(
        anyOf(
          { path: 'subject.title', op: 'contains', value: 'match' },
          { path: 'subject.status', op: 'eq', value: 'draft' },
        ),
      ),
    ).resolves.toHaveLength(2);
  });

  it("reads `me` as the member asking, and another organisation's posts never match", async () => {
    const { orgId, admin, site } = await setup();

    const writer = clientAs(orgId, {
      userId: 'writer',
      permissions: [P.view, P.publish, P.allAuthors, P.allLanguages],
    });

    const mine = await writer.posts.create({ websiteId: site.id, title: 'Mine' });

    await admin.posts.create({ websiteId: site.id, title: 'Theirs' });

    const other = await setup();

    await other.admin.posts.create({ websiteId: other.site.id, title: 'Mine too' });

    await expect(
      writer.posts.list({
        websiteId: site.id,
        filter: filter({ path: 'subject.authorId', op: 'in', value: ['me'] }),
      }),
    ).resolves.toMatchObject({ posts: [{ id: mine.id }], totalCount: 1 });
    // The other organisation's website is not one this member can open, filter or not.
    await expect(
      writer.posts.list({
        websiteId: other.site.id,
        filter: filter({ path: 'subject.title', op: 'contains', value: 'Mine' }),
      }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      writer.websites.list({ filter: filter({ path: 'subject.name', op: 'eq', value: 'News' }) }),
    ).resolves.toEqual([expect.objectContaining({ id: site.id })]);
  });

  it('reads posts in the language the filter picks', async () => {
    const { admin, site } = await setup(['en', 'mn']);

    await admin.posts.create({
      websiteId: site.id,
      title: 'Hello',
      translations: [{ language: 'mn', title: 'Сайн уу' }],
    });

    const list = await admin.posts.list({
      websiteId: site.id,
      filter: filter({ path: 'subject.language', op: 'eq', value: 'mn' }),
    });

    expect(list).toMatchObject({ language: 'mn', posts: [{ title: 'Сайн уу' }] });
  });

  it("reads them in the one language the filter menu's 'is any of' picks", async () => {
    const { admin, site } = await setup(['en', 'mn']);

    await admin.posts.create({
      websiteId: site.id,
      title: 'Hello',
      translations: [{ language: 'mn', title: 'Сайн уу' }],
    });

    // The filter menu's select starts a rule as "is any of", so picking English sends this.
    await expect(
      admin.posts.list({
        websiteId: site.id,
        filter: filter({ path: 'subject.language', op: 'in', value: ['en'] }),
      }),
    ).resolves.toMatchObject({ language: 'en', posts: [{ title: 'Hello' }] });
    await expect(
      admin.pages.list({
        websiteId: site.id,
        filter: filter({ path: 'subject.language', op: 'in', value: ['mn'] }),
      }),
    ).resolves.toMatchObject({ pages: [] });
    // Two languages at once is no one reading language.
    await expect(
      admin.posts.list({
        websiteId: site.id,
        filter: filter({ path: 'subject.language', op: 'in', value: ['en', 'mn'] }),
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('refuses a field the list has none for, and a malformed filter', async () => {
    const { admin, site } = await setup();

    await expect(
      admin.posts.list({
        websiteId: site.id,
        filter: filter({ path: 'subject.orgId', op: 'eq', value: 'x' }),
      }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      admin.tags.list({
        websiteId: site.id,
        filter: anyOf({ path: 'subject.language', op: 'eq', value: 'en' }),
      }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(admin.posts.list({ websiteId: site.id, filter: '{' })).rejects.toMatchObject({
      status: 400,
    });
  });

  it('needs view, filter or not', async () => {
    const { orgId, site } = await setup();
    const outsider = clientAs(orgId, { permissions: [] });

    await expect(
      outsider.posts.list({
        websiteId: site.id,
        filter: filter({ path: 'subject.status', op: 'eq', value: 'draft' }),
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('narrows tags, categories, menus, post types, custom fields and pages', async () => {
    const { admin, site } = await setup();
    const name = (value: string) => filter({ path: 'subject.name', op: 'contains', value });
    const label = (value: string) => filter({ path: 'subject.label', op: 'contains', value });

    await admin.tags.create({ websiteId: site.id, name: 'Sport' });
    await admin.tags.create({ websiteId: site.id, name: 'Music' });
    await admin.categories.create({ websiteId: site.id, name: 'World' });
    const local = await admin.categories.create({ websiteId: site.id, name: 'Local' });

    await admin.categories.toggleStatus({ id: local.id });
    await admin.menus.create({ websiteId: site.id, label: 'Home', kind: 'main' });
    await admin.menuLists.create({ websiteId: site.id, name: 'Footer' });
    await admin.menus.create({ websiteId: site.id, label: 'Privacy', kind: 'footer' });
    await admin.postTypes.create({
      websiteId: site.id,
      code: 'event',
      label: 'Event',
      pluralLabel: 'Events',
      isActive: false,
    });

    const venue = await admin.fieldGroups.create({
      websiteId: site.id,
      label: 'Venue',
      code: 'venue',
      rules: [[{ param: 'postType', operator: 'is', value: 'post' }]],
    });

    await admin.pages.create({ websiteId: site.id, name: 'About' });

    const input = { websiteId: site.id };

    await expect(admin.tags.list({ ...input, filter: name('spo') })).resolves.toMatchObject({
      tags: [{ name: 'Sport' }],
    });
    await expect(
      admin.categories.list({
        ...input,
        filter: filter({ path: 'subject.status', op: 'eq', value: 'inactive' }),
      }),
    ).resolves.toMatchObject({ categories: [{ id: local.id }] });
    await expect(
      admin.menus.list({
        ...input,
        filter: filter({ path: 'subject.kind', op: 'in', value: ['footer'] }),
      }),
    ).resolves.toEqual([expect.objectContaining({ label: 'Privacy' })]);
    await expect(admin.menus.list({ ...input, search: 'hom' })).resolves.toEqual([
      expect.objectContaining({ label: 'Home' }),
    ]);
    await expect(
      admin.postTypes.list({
        ...input,
        filter: filter({ path: 'subject.isActive', op: 'eq', value: true }),
      }),
    ).resolves.toEqual([]);
    await expect(admin.fieldGroups.list({ ...input, filter: label('ven') })).resolves.toEqual([
      expect.objectContaining({ label: 'Venue' }),
    ]);
    await expect(
      admin.fieldGroups.list({
        ...input,
        filter: filter({ path: 'subject.postTypeIds', op: 'in', value: ['page'] }),
      }),
    ).resolves.toEqual([]);
    await expect(
      admin.fieldGroups.list({
        ...input,
        filter: filter({ path: 'subject.postTypeIds', op: 'in', value: ['post'] }),
      }),
    ).resolves.toEqual([expect.objectContaining({ label: 'Venue' })]);
    // The filter follows the rules as they change.
    await admin.fieldGroups.update({
      id: venue.id,
      rules: [[{ param: 'postType', operator: 'is', value: 'page' }]],
    });
    await expect(
      admin.fieldGroups.list({
        ...input,
        filter: filter({ path: 'subject.postTypeIds', op: 'in', value: ['page'] }),
      }),
    ).resolves.toEqual([expect.objectContaining({ label: 'Venue' })]);
    await expect(admin.pages.list({ ...input, filter: name('abo') })).resolves.toMatchObject({
      totalCount: 1,
    });
    await expect(
      admin.pages.list({
        ...input,
        filter: filter({ path: 'subject.createdBy', op: 'eq', value: 'me' }),
      }),
    ).resolves.toMatchObject({ totalCount: 1 });
    await expect(admin.websites.list({ search: 'news.mn' })).resolves.toHaveLength(1);
  });
});
