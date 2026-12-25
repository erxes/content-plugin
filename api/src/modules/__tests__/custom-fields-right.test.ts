import { readFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS as P } from '#/core.ts';
import { db } from '#/db/client.ts';
import { ALL_PERMISSIONS, clientAs, newOrg } from '#/test/clients.ts';

// The right to see and fill in custom fields (`content.post.custom_fields`): without it a member
// is sent no values, and nothing they save changes the ones they can't see.

const MINE = [{ field: 'venue', value: 'Main hall' }];
const THEIRS = [{ field: 'venue', value: 'Их танхим' }];
const CHANGED = [{ field: 'venue', value: 'Elsewhere' }];

const team = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId);

  const limited = clientAs(orgId, {
    userId: 'ann',
    permissions: ALL_PERMISSIONS.filter((action) => action !== P.customFields),
  });

  const site = await admin.websites.create({ name: 'Events', languages: ['en', 'mn'] });

  return { admin, limited, websiteId: site.id };
};

const translations = [{ language: 'mn', title: 'Нээлт', customFieldsData: THEIRS }];

describe('a post, for a member who may not see custom fields', () => {
  it('comes without its values, in the lists and in every language', async () => {
    const { admin, limited, websiteId } = await team();

    const { id } = await admin.posts.create({
      websiteId,
      title: 'Open day',
      customFieldsData: MINE,
      translations,
    });

    const seen = [
      await limited.posts.get({ id }),
      await limited.posts.get({ id, language: 'mn' }),
      await limited.posts.list({ websiteId }),
      await limited.translations.list({ objectType: 'post', objectId: id }),
      await limited.posts.toggleFeatured({ id }),
    ];

    expect(seen[0]).toMatchObject({ post: { title: 'Open day', customFieldsData: [] } });
    expect(seen[2]).toMatchObject({ posts: [{ title: 'Open day', customFieldsData: [] }] });
    expect(JSON.stringify(seen)).not.toContain('venue');

    // Dates still arrive as dates.
    expect((await limited.posts.get({ id })).post.createdAt).toBeInstanceOf(Date);
    await expect(admin.posts.get({ id })).resolves.toMatchObject({
      post: { customFieldsData: MINE },
    });
  });

  it('keeps its values when they save it, in the default language and in another', async () => {
    const { admin, limited, websiteId } = await team();

    const { id } = await admin.posts.create({
      websiteId,
      title: 'Open day',
      customFieldsData: MINE,
      translations,
    });

    // As a script does that sends back what it was given.
    await expect(
      limited.posts.update({ id, title: 'Open week', customFieldsData: [] }),
    ).resolves.toMatchObject({ title: 'Open week', customFieldsData: [] });
    await limited.posts.update({ id, language: 'mn', title: 'Долоо хоног', customFieldsData: [] });
    await limited.posts.update({
      id,
      translations: [{ language: 'mn', excerpt: 'Товч', customFieldsData: CHANGED }],
    });

    const { post, translations: saved } = await admin.posts.get({ id });

    expect(post).toMatchObject({ title: 'Open week', customFieldsData: MINE });
    expect(saved).toMatchObject([
      { title: 'Долоо хоног', excerpt: 'Товч', customFieldsData: THEIRS },
    ]);
  });

  it('is written without values, and copied with the ones it has', async () => {
    const { admin, limited, websiteId } = await team();
    const written = await limited.posts.create({ websiteId, title: 'New', customFieldsData: MINE });

    await expect(admin.posts.get({ id: written.id })).resolves.toMatchObject({
      post: { customFieldsData: [] },
    });

    const { id } = await admin.posts.create({
      websiteId,
      title: 'Open day',
      customFieldsData: MINE,
    });

    const copy = await limited.posts.duplicate({ id });

    expect(copy.customFieldsData).toEqual([]);
    await expect(admin.posts.get({ id: copy.id })).resolves.toMatchObject({
      post: { customFieldsData: MINE },
    });
  });

  it('keeps the values of a translation whose text they delete', async () => {
    const { admin, limited, websiteId } = await team();
    const target = { objectType: 'post' as const };

    const { id } = await admin.posts.create({ websiteId, title: 'Open day', translations });
    const [row] = await admin.translations.list({ ...target, objectId: id });

    await limited.translations.remove({ id: row?.id ?? '' });
    await expect(admin.translations.list({ ...target, objectId: id })).resolves.toMatchObject([
      { title: '', customFieldsData: THEIRS },
    ]);

    await admin.translations.remove({ id: row?.id ?? '' });
    await expect(admin.translations.list({ ...target, objectId: id })).resolves.toEqual([]);
  });
});

describe('pages and categories, for a member who may not see custom fields', () => {
  it('hide and keep a page’s values', async () => {
    const { admin, limited, websiteId } = await team();

    const { id } = await admin.pages.create({
      websiteId,
      name: 'About',
      customFieldsData: MINE,
      translations: [{ language: 'mn', title: 'Бидний тухай', customFieldsData: THEIRS }],
    });

    expect(JSON.stringify(await limited.pages.get({ id }))).not.toContain('venue');

    await limited.pages.update({ id, name: 'About us', customFieldsData: CHANGED });
    await limited.translations.upsert({
      objectType: 'page',
      objectId: id,
      language: 'mn',
      title: 'Тухай',
      customFieldsData: CHANGED,
    });

    const { page, translations: saved } = await admin.pages.get({ id });

    expect(page).toMatchObject({ name: 'About us', customFieldsData: MINE });
    expect(saved).toMatchObject([{ title: 'Тухай', customFieldsData: THEIRS }]);
  });

  it('hide and keep a category’s values', async () => {
    const { admin, limited, websiteId } = await team();

    const { id } = await admin.categories.create({
      websiteId,
      name: 'Arts',
      customFieldsData: MINE,
    });

    expect(JSON.stringify(await limited.categories.list({ websiteId }))).not.toContain('venue');

    await limited.categories.update({ id, name: 'Art', customFieldsData: CHANGED });
    await expect(admin.categories.get({ id })).resolves.toMatchObject({
      category: { name: 'Art', customFieldsData: MINE },
    });
  });
});

it('a member with the right sees and changes the values', async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId);

  const writer = clientAs(orgId, {
    permissions: [P.view, P.submit, P.edit, P.allLanguages, P.customFields],
  });

  const site = await admin.websites.create({ name: 'Events' });

  const { id } = await writer.posts.create({
    websiteId: site.id,
    title: 'A',
    customFieldsData: MINE,
  });

  await expect(writer.posts.update({ id, customFieldsData: CHANGED })).resolves.toMatchObject({
    customFieldsData: CHANGED,
  });
});

it('every ready-made role starts with the right, and an admin takes it away', async () => {
  const admin = clientAs(newOrg());
  const { roles } = await admin.roles.list({});

  expect(roles.filter((role) => !role.permissions.includes(P.customFields))).toEqual([]);

  const editor = roles.find((role) => role.key === 'editor');

  const saved = await admin.roles.update({ id: editor?.id ?? '', permissions: [P.view, P.edit] });

  expect(saved.permissions).not.toContain(P.customFields);
});

it('migration 0048 gives the right to every role that views posts, once', async () => {
  const admin = clientAs(newOrg());
  const desk = await admin.roles.create({ name: 'Desk', permissions: [P.view, P.edit] });
  const ads = await admin.roles.create({ name: 'Ads', permissions: [P.banners] });

  const migration = readFileSync(
    new URL('../../../drizzle/0048_custom_fields_right.sql', import.meta.url),
    'utf8',
  );

  for (const statement of migration.split('--> statement-breakpoint')) {
    await db.execute(sql.raw(statement));
  }

  const { roles } = await admin.roles.list({});
  const permissionsOf = (id: string) => roles.find((role) => role.id === id)?.permissions;

  expect(permissionsOf(desk.id)).toEqual([P.view, P.edit, P.customFields]);
  expect(permissionsOf(ads.id)).toEqual([P.banners]);
  expect(
    roles
      .find((role) => role.key === 'editor')
      ?.permissions.filter((action) => action === P.customFields),
  ).toHaveLength(1);
});
