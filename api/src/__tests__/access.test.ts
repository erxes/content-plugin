import type { PluginMember } from '@erxes/plugin-sdk';
import { type AnyProcedure, call, isProcedure, resolveContractProcedures } from '@orpc/server';
import { describe, expect, it } from 'vite-plus/test';
import { router } from '#/router.ts';
import { ALL_PERMISSIONS, clientAs, newOrg } from '#/test/clients.ts';

// Every procedure, found by walking the router, so a new one is covered the day it lands.
const procedures: [string, AnyProcedure][] = [];

await resolveContractProcedures({ router, path: [] }, ({ contract, path }) => {
  if (isProcedure(contract)) procedures.push([path.join('.'), contract]);
});

/** `me` tells any signed-in member what they hold, so the UI can hide the rest. */
const OPEN = new Set(['me']);

/**
 * What a read-only organisation (one whose plan dropped the plugin) may still call. `signIn`
 * only reads the website's portal id: it no longer makes a portal. `editors` lists who reviews,
 * `copies` which of a post's images are watermarked, `mine` the member's own post types,
 * `check` and `suggest` read the spelling dictionary, `pending` counts comments to moderate,
 * and `uses` and `usage` say what holds a file.
 */
const READS = new Set([
  'list',
  'get',
  'count',
  'reach',
  'ofCustomer',
  'mostViewed',
  'signIn',
  'portals',
  'editors',
  'copies',
  'open',
  'mine',
  'check',
  'suggest',
  'pending',
  'uses',
  'usage',
]);

const memberOf = (permissions: string[], canChange = true): PluginMember => ({
  userId: 'user-a',
  orgId: newOrg(),
  role: 'member',
  permissions,
  can: (action) => permissions.includes(action),
  tier: 'pro',
  access: canChange ? 'full' : 'read_only',
  saas: false,
  bundles: [],
  canChange: () => canChange,
});

const guarded = procedures.filter(([path]) => !OPEN.has(path));
const isRead = ([path]: [string, AnyProcedure]) => READS.has(path.split('.').at(-1) ?? '');
const reads = guarded.filter(isRead);
const changes = guarded.filter((entry) => !isRead(entry));

describe('every procedure', () => {
  it('is found in the router', () => {
    expect(guarded.length).toBeGreaterThan(50);
  });

  // The permission check runs before input validation, so any input reaches it.
  it.each(guarded)('%s refuses a member without its permission', async (_path, procedure) => {
    await expect(call(procedure, {}, { context: { member: memberOf([]) } })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it.each(reads)('%s still reads in a read-only organisation', async (_path, procedure) => {
    const answer = call(procedure, {}, { context: { member: memberOf(ALL_PERMISSIONS, false) } });

    // With no input it may be a bad request, but never a refusal.
    await expect(answer.catch((error: unknown) => error)).resolves.not.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it.each(changes)('%s refuses a read-only organisation', async (_path, procedure) => {
    await expect(
      call(procedure, {}, { context: { member: memberOf(ALL_PERMISSIONS, false) } }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', message: /Read-only/u });
  });

  it('answers `me` for a member without permissions', async () => {
    const [, me] = procedures.find(([path]) => path === 'me') ?? [];

    if (!me) throw new Error('no me procedure');

    await expect(call(me, {}, { context: { member: memberOf([]) } })).resolves.toMatchObject({
      permissions: [],
    });
  });
});

const recordsOf = async (orgId: string) => {
  const admin = clientAs(orgId, { userId: 'admin' });
  const site = await admin.websites.create({ name: 'News' });
  const websiteId = site.id;

  return {
    admin,
    ids: {
      websites: websiteId,
      posts: (await admin.posts.create({ websiteId, title: 'Hello', status: 'published' })).id,
      categories: (await admin.categories.create({ websiteId, name: 'World' })).id,
      tags: (await admin.tags.create({ websiteId, name: 'Sport' })).id,
      pages: (await admin.pages.create({ websiteId, name: 'About' })).id,
      menus: (await admin.menus.create({ websiteId, label: 'About', kind: 'main' })).id,
      postTypes: (
        await admin.postTypes.create({
          websiteId,
          code: 'event',
          label: 'Event',
          pluralLabel: 'Events',
        })
      ).id,
      fieldGroups: (await admin.fieldGroups.create({ websiteId, code: 'extra', label: 'Extra' }))
        .id,
    },
  };
};

describe("another organisation's records", () => {
  it('are not found, changed or removed by id, even with every permission', async () => {
    const mine = await recordsOf(newOrg());
    const outsider = clientAs(newOrg(), { userId: 'admin' });

    for (const [group, id] of Object.entries(mine.ids)) {
      for (const name of ['get', 'update', 'remove']) {
        const [, procedure] = procedures.find(([path]) => path === `${group}.${name}`) ?? [];

        if (!procedure) throw new Error(`no ${group}.${name}`);

        await expect(
          call(procedure, { id }, { context: { member: memberOf(ALL_PERMISSIONS) } }),
          `${group}.${name}`,
        ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      }
    }

    await expect(outsider.websites.list({})).resolves.toEqual([]);
    // Everything is still there for its own organisation.
    await expect(mine.admin.posts.get({ id: mine.ids.posts })).resolves.toMatchObject({
      post: { title: 'Hello' },
    });
    await expect(mine.admin.menus.get({ id: mine.ids.menus })).resolves.toMatchObject({
      item: { label: 'About' },
    });
  });
});
