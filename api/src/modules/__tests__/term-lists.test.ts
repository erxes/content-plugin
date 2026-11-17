import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { withOrg } from '#/db/client.ts';
import { fieldGroups, menuItems } from '#/db/schema/pages.ts';
import { categories, postTypes } from '#/db/schema/posts.ts';
import { websites } from '#/db/schema/websites.ts';
import { createApp } from '#/server.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin' });
  const site = await admin.websites.create({ name: 'News' });

  return { orgId, admin, site };
};

describe('tag and page lists', () => {
  it('page tags by name, find them by search, and read picked ones by id', async () => {
    const { admin, site } = await setup();
    const names = ['Weather', 'Art', 'Sport', 'Economy', 'Health'];
    const created = [];

    for (const name of names) created.push(await admin.tags.create({ websiteId: site.id, name }));

    const first = await admin.tags.list({ websiteId: site.id, limit: 2 });

    const second = await admin.tags.list({
      websiteId: site.id,
      limit: 2,
      cursor: first.pageInfo.endCursor ?? undefined,
    });

    expect(first.data.map((tag) => tag.name)).toEqual(['Art', 'Economy']);
    expect(first).toMatchObject({ totalCount: 5, pageInfo: { hasNextPage: true } });
    expect(second.data.map((tag) => tag.name)).toEqual(['Health', 'Sport']);
    await expect(admin.tags.list({ websiteId: site.id, search: 'eat' })).resolves.toMatchObject({
      data: [{ name: 'Weather' }],
    });

    const picked = [created[0]?.id ?? '', created[2]?.id ?? ''];

    await expect(admin.tags.list({ websiteId: site.id, ids: picked })).resolves.toMatchObject({
      data: [{ name: 'Sport' }, { name: 'Weather' }],
      totalCount: 2,
    });
  });

  it('page pages newest first', async () => {
    const { admin, site } = await setup();

    for (const name of ['About', 'Contact', 'Jobs']) {
      await admin.pages.create({ websiteId: site.id, name });
    }

    const first = await admin.pages.list({ websiteId: site.id, limit: 2 });

    const rest = await admin.pages.list({
      websiteId: site.id,
      cursor: first.pageInfo.endCursor ?? undefined,
    });

    expect([...first.data, ...rest.data].map((page) => page.name)).toEqual([
      'Jobs',
      'Contact',
      'About',
    ]);
  });

  it('refuse a page under itself, however deep', async () => {
    const { admin, site } = await setup();
    const top = await admin.pages.create({ websiteId: site.id, name: 'Top' });

    const middle = await admin.pages.create({
      websiteId: site.id,
      name: 'Middle',
      parentId: top.id,
    });

    const bottom = await admin.pages.create({
      websiteId: site.id,
      name: 'Bottom',
      parentId: middle.id,
    });

    await expect(admin.pages.update({ id: top.id, parentId: bottom.id })).rejects.toMatchObject({
      status: 400,
      message: 'A page cannot sit under itself',
    });
    await expect(admin.pages.update({ id: bottom.id, parentId: top.id })).resolves.toMatchObject({
      parentId: top.id,
    });
  });
});

describe('whole lists', () => {
  it('hold at most 1000 categories, menu entries, post types and field groups a website', async () => {
    const { orgId, admin, site } = await setup();

    await withOrg(orgId, async (tx) => {
      await tx.execute(sql`
        insert into ${categories} (org_id, website_id, id, name, slug)
        select ${orgId}, ${site.id}, 'bulk-' || n, 'Bulk ' || n, 'bulk-' || n
        from generate_series(1, 1000) as n`);
      await tx.execute(sql`
        insert into ${menuItems} (org_id, website_id, id, kind, label, "order")
        select ${orgId}, ${site.id}, 'bulk-' || n, 'main', 'Bulk ' || n, n
        from generate_series(1, 1000) as n`);
      await tx.execute(sql`
        insert into ${postTypes} (org_id, website_id, id, code, label, plural_label)
        select ${orgId}, ${site.id}, 'bulk-' || n, 'bulk' || n, 'Bulk', 'Bulk'
        from generate_series(1, 1000) as n`);
      await tx.execute(sql`
        insert into ${fieldGroups} (org_id, website_id, id, code, label, "order")
        select ${orgId}, ${site.id}, 'bulk-' || n, 'bulk' || n, 'Bulk', n
        from generate_series(1, 1000) as n`);
    });

    await expect(
      admin.categories.create({ websiteId: site.id, name: 'One more' }),
    ).rejects.toMatchObject({ code: 'LIMIT_EXCEEDED', status: 400 });
    await expect(
      admin.menus.create({ websiteId: site.id, label: 'One more', kind: 'main' }),
    ).rejects.toMatchObject({ code: 'LIMIT_EXCEEDED', status: 400 });
    await expect(
      admin.postTypes.create({ websiteId: site.id, code: 'more', label: 'M', pluralLabel: 'M' }),
    ).rejects.toMatchObject({ code: 'LIMIT_EXCEEDED', status: 400 });
    await expect(
      admin.fieldGroups.create({ websiteId: site.id, code: 'more', label: 'More' }),
    ).rejects.toMatchObject({ code: 'LIMIT_EXCEEDED', status: 400 });

    // Each whole list still reads, every one of the thousand.
    const lengths = await Promise.all([
      admin.categories.list({ websiteId: site.id }),
      admin.menus.list({ websiteId: site.id }),
      admin.postTypes.list({ websiteId: site.id }),
      admin.fieldGroups.list({ websiteId: site.id }),
    ]);

    expect(lengths.map(({ data }) => data.length)).toEqual([1000, 1000, 1000, 1000]);
  });

  it('hold at most 1000 websites an organisation', async () => {
    const { orgId, admin } = await setup();

    await withOrg(orgId, (tx) =>
      tx.execute(sql`
        insert into ${websites} (org_id, id, name, created_by)
        select ${orgId}, 'bulk-' || n, 'Bulk ' || n, 'admin'
        from generate_series(1, 999) as n`),
    );

    await expect(admin.websites.create({ name: 'One more' })).rejects.toMatchObject({
      code: 'LIMIT_EXCEEDED',
      status: 400,
    });
    await expect(admin.websites.list().then(({ data }) => data.length)).resolves.toBe(1000);
  });
});

let base = '';
let server: ReturnType<ReturnType<typeof createApp>['listen']>;

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server = createApp().listen(0, '127.0.0.1', () => resolve());
  });

  const address = server.address();

  if (!address || typeof address === 'string') throw new Error('not listening on a port');

  base = `http://127.0.0.1:${address.port}/public/v1`;
});

afterAll(() => {
  server.close();
});

const Page = z.object({
  data: z.array(z.object({ name: z.string() })),
  pageInfo: z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullable() }),
  totalCount: z.number(),
  language: z.string(),
});

/** Every name in `path`, a page of two at a time. */
const walk = async (key: string, path: string) => {
  const names: string[] = [];
  let cursor = '';

  for (;;) {
    const response = await fetch(`${base}${path}?limit=2${cursor && `&cursor=${cursor}`}`, {
      headers: { 'x-api-key': key },
    });

    const page = Page.parse(await response.json());

    names.push(...page.data.map((row) => row.name));

    if (!page.pageInfo.hasNextPage) return names;

    cursor = page.pageInfo.endCursor ?? '';
  }
};

describe('the website API', () => {
  it('pages tags by name and pages newest first', async () => {
    const { admin, site } = await setup();
    const { key } = await admin.websiteKeys.replace({ websiteId: site.id });

    for (const name of ['Sport', 'Art', 'Health']) {
      await admin.tags.create({ websiteId: site.id, name });
    }

    for (const name of ['About', 'Contact', 'Jobs']) {
      await admin.pages.create({ websiteId: site.id, name });
    }

    await expect(walk(key, '/tags')).resolves.toEqual(['Art', 'Health', 'Sport']);
    await expect(walk(key, '/pages')).resolves.toEqual(['Jobs', 'Contact', 'About']);
  });

  it('reads categories, menus, post types and field groups whole, in `data`', async () => {
    const { admin, site } = await setup();
    const { key } = await admin.websiteKeys.replace({ websiteId: site.id });

    await admin.categories.create({ websiteId: site.id, name: 'News' });
    await admin.menus.create({ websiteId: site.id, kind: 'main', label: 'Home' });
    await admin.postTypes.create({
      websiteId: site.id,
      code: 'event',
      label: 'E',
      pluralLabel: 'E',
    });
    await admin.fieldGroups.create({ websiteId: site.id, code: 'venue', label: 'Venue' });

    const read = async (path: string) => {
      const response = await fetch(`${base}${path}`, { headers: { 'x-api-key': key } });

      return z.object({ data: z.array(z.object({}).loose()) }).parse(await response.json()).data;
    };

    const lists = await Promise.all(
      ['/categories', '/menus', '/post-types', '/field-groups'].map(read),
    );

    expect(lists.map((list) => list.length)).toEqual([1, 1, 1, 1]);
  });
});
