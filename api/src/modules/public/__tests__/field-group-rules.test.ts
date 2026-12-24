import type * as Sdk from '@erxes/plugin-sdk';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import type * as CoreModule from '#/core.ts';
import type { RuleParam } from '#/db/enums.ts';
import { type FieldGroupRule, type FieldGroupRules, MAX_RULE_GROUPS } from '#/db/schema/shapes.ts';
import { createApp } from '#/server.ts';
import { clientAs, newOrg, portalTokenOf } from '#/test/clients.ts';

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

let base = '';
let server: ReturnType<ReturnType<typeof createApp>['listen']>;

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    // On the address the test calls, so no other process on that port answers.
    server = createApp().listen(0, '127.0.0.1', () => resolve());
  });

  const address = server.address();

  if (!address || typeof address === 'string') throw new Error('not listening on a port');

  base = `http://127.0.0.1:${address.port}/portal/v1`;
});

afterAll(() => {
  server.close();
});

const Shown = z.object({ customFieldsMap: z.record(z.string(), z.unknown()) });

/** The codes of the field groups the website API shows on the record at `path`. */
const groupsOn = async (token: string, path: string) => {
  const response = await fetch(`${base}${path}`, { headers: { 'x-portal-token': token } });

  return Object.keys(Shown.parse(await response.json()).customFieldsMap).toSorted();
};

const is = (param: RuleParam, value: string): FieldGroupRule => ({ param, operator: 'is', value });

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId);
  const site = await admin.websites.create({ name: 'Club' });
  const token = await portalTokenOf(orgId, site.id);
  const websiteId = site.id;

  const event = await admin.postTypes.create({
    websiteId,
    code: 'event',
    label: 'Event',
    pluralLabel: 'Events',
  });

  const sports = await admin.categories.create({ websiteId, name: 'Sports' });

  const football = await admin.categories.create({
    websiteId,
    name: 'Football',
    parentId: sports.id,
  });

  const music = await admin.categories.create({ websiteId, name: 'Music' });
  const about = await admin.pages.create({ websiteId, name: 'About', status: 'published' });

  const team = await admin.pages.create({
    websiteId,
    name: 'Team',
    status: 'published',
    parentId: about.id,
  });

  return { admin, token, websiteId, event, sports, football, music, about, team };
};

describe('field group rules on the website API', () => {
  it('shows a group where every rule of one of its groups holds', async () => {
    const { admin, token, websiteId, event, sports, football, music, about, team } = await setup();

    const post = (title: string, type: string, categoryIds: string[]) =>
      admin.posts.create({ websiteId, title, type, categoryIds, status: 'published' });

    const match = await post('Final', 'event', [sports.id]);
    const elsewhere = await post('Concert', 'event', [music.id]);
    const plain = await post('News', 'post', [sports.id]);
    const left = await post('Old news', 'post', []);

    const group = (code: string, rules: FieldGroupRules) =>
      admin.fieldGroups.create({ websiteId, label: code, code, rules });

    await group('match', [[is('postType', event.id), is('postCategory', sports.id)]]);
    await group('team', [[is('pageParent', about.id)]]);
    await group('kinds', [[is('categoryParent', sports.id)], [is('category', music.id)]]);
    await group('news', [
      [is('postType', 'post'), { param: 'postCategory', operator: 'isNot', value: sports.id }],
    ]);

    await expect(groupsOn(token, `/posts/${match.id}?by=id`)).resolves.toEqual(['match']);
    await expect(groupsOn(token, `/posts/${elsewhere.id}?by=id`)).resolves.toEqual([]);
    await expect(groupsOn(token, `/posts/${plain.id}?by=id`)).resolves.toEqual([]);
    await expect(groupsOn(token, `/posts/${left.id}?by=id`)).resolves.toEqual(['news']);
    await expect(groupsOn(token, `/pages/${team.id}`)).resolves.toEqual(['team']);
    await expect(groupsOn(token, `/pages/${about.id}`)).resolves.toEqual([]);
    await expect(groupsOn(token, `/categories/${football.id}`)).resolves.toEqual(['kinds']);
    await expect(groupsOn(token, `/categories/${music.id}`)).resolves.toEqual(['kinds']);
    await expect(groupsOn(token, `/categories/${sports.id}`)).resolves.toEqual([]);
  });

  it('lists the groups whose rules name a post type, page or category', async () => {
    const { admin, token, websiteId, event, sports, about } = await setup();

    await admin.fieldGroups.create({
      websiteId,
      label: 'Match',
      code: 'match',
      rules: [[is('postType', event.id), is('postCategory', sports.id)]],
    });
    await admin.fieldGroups.create({
      websiteId,
      label: 'About',
      code: 'about',
      rules: [[is('page', about.id)]],
    });

    const codes = async (query: string) => {
      const response = await fetch(`${base}/field-groups?${query}`, {
        headers: { 'x-portal-token': token },
      });

      return z
        .array(z.object({ code: z.string() }))
        .parse(await response.json())
        .map((group) => group.code);
    };

    await expect(codes('postType=event')).resolves.toEqual(['match']);
    await expect(codes(`categoryId=${sports.id}`)).resolves.toEqual(['match']);
    await expect(codes(`pageId=${about.id}`)).resolves.toEqual(['about']);
    await expect(admin.fieldGroups.list({ websiteId, pageId: about.id })).resolves.toEqual([
      expect.objectContaining({ code: 'about', rules: [[is('page', about.id)]] }),
    ]);
  });

  it('refuses a rule that names one post', async () => {
    const orgId = newOrg();
    const site = await clientAs(orgId).websites.create({ name: 'News', portalAccess: 'write' });
    const token = await portalTokenOf(orgId, site.id);

    const add = (code: string, rule: { param: string; operator: string; value: string }) =>
      fetch(`${base}/field-groups`, {
        method: 'POST',
        headers: { 'x-portal-token': token, 'content-type': 'application/json' },
        body: JSON.stringify({ label: code, code, rules: [[rule]] }),
      });

    expect((await add('one', { param: 'post', operator: 'is', value: 'a-post' })).status).toBe(400);
    expect((await add('posts', { param: 'postType', operator: 'is', value: 'post' })).ok).toBe(
      true,
    );
  });

  it('keeps as many rule groups as the old lists could make', async () => {
    const { admin, token, websiteId, sports } = await setup();
    const most = Array.from({ length: MAX_RULE_GROUPS }, () => [is('postCategory', sports.id)]);

    const group = await admin.fieldGroups.create({
      websiteId,
      label: 'Many',
      code: 'many',
      rules: most,
    });

    await expect(admin.fieldGroups.list({ websiteId })).resolves.toHaveLength(1);
    await expect(admin.fieldGroups.get({ id: group.id })).resolves.toMatchObject({
      rules: { length: MAX_RULE_GROUPS },
    });

    const response = await fetch(`${base}/field-groups`, { headers: { 'x-portal-token': token } });

    expect(response.status).toBe(200);
    await expect(
      admin.fieldGroups.update({ id: group.id, rules: [...most, [is('page', sports.id)]] }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
});
