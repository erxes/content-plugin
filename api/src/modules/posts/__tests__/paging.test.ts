import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { withOrg } from '#/db/client.ts';
import { posts } from '#/db/schema/posts.ts';
import { createApp } from '#/server.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

type Client = ReturnType<typeof clientAs>;

type ListInput = Parameters<Client['posts']['list']>[0];

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin' });
  const site = await admin.websites.create({ name: 'News' });

  return { orgId, admin, site };
};

/** `count` published posts, created in order: "Post 1" is the oldest. */
const addPosts = async (admin: Client, websiteId: string, count: number) => {
  const created = [];

  for (let n = 1; n <= count; n += 1) {
    created.push(await admin.posts.create({ websiteId, title: `Post ${n}`, status: 'published' }));
  }

  return created;
};

/** Every page from the first, following `endCursor`: the titles in order. */
const walk = async (admin: Client, input: ListInput) => {
  const titles: string[] = [];
  let cursor: string | undefined;

  for (;;) {
    const page = await admin.posts.list({ ...input, cursor });

    titles.push(...page.data.map((post) => post.title));

    if (!page.pageInfo.hasNextPage) return titles;

    cursor = page.pageInfo.endCursor ?? undefined;
  }
};

const titlesOf = (page: { data: { title: string }[] }) => page.data.map((post) => post.title);

describe('post lists in keyset pages', () => {
  it('walks every post once, newest first, with the count of all of them', async () => {
    const { admin, site } = await setup();

    await addPosts(admin, site.id, 7);

    const first = await admin.posts.list({ websiteId: site.id, limit: 3 });

    expect(first).toMatchObject({
      totalCount: 7,
      totalCapped: false,
      pageInfo: { hasNextPage: true, hasPreviousPage: false },
    });
    await expect(walk(admin, { websiteId: site.id, limit: 3 })).resolves.toEqual([
      'Post 7',
      'Post 6',
      'Post 5',
      'Post 4',
      'Post 3',
      'Post 2',
      'Post 1',
    ]);
  });

  it('pages back, and reopens at a remembered post', async () => {
    const { admin, site } = await setup();
    const created = await addPosts(admin, site.id, 5);
    const middle = created[2]?.id;

    const after = await admin.posts.list({ websiteId: site.id, limit: 2, cursor: middle });

    const before = await admin.posts.list({
      websiteId: site.id,
      limit: 2,
      cursor: middle,
      direction: 'backward',
    });

    const reopened = await admin.posts.list({
      websiteId: site.id,
      limit: 2,
      cursor: middle,
      cursorMode: 'inclusive',
    });

    expect(titlesOf(after)).toEqual(['Post 2', 'Post 1']);
    expect(after.pageInfo).toMatchObject({ hasNextPage: false, hasPreviousPage: true });
    expect(titlesOf(before)).toEqual(['Post 5', 'Post 4']);
    expect(before.pageInfo).toMatchObject({ hasNextPage: true, hasPreviousPage: false });
    expect(titlesOf(reopened)).toEqual(['Post 3', 'Post 2']);
  });

  it('refuses a cursor that is gone or from another website', async () => {
    const { admin, site } = await setup();
    const [gone] = await addPosts(admin, site.id, 2);
    const other = await admin.websites.create({ name: 'Other' });
    const [elsewhere] = await addPosts(admin, other.id, 1);

    await admin.posts.remove({ id: gone?.id ?? '' });

    for (const cursor of [gone?.id, elsewhere?.id]) {
      await expect(admin.posts.list({ websiteId: site.id, cursor })).rejects.toMatchObject({
        code: 'INVALID_CURSOR',
        status: 400,
      });
    }

    // Reopening at a post that is gone starts from the top.
    await expect(
      admin.posts.list({ websiteId: site.id, cursor: gone?.id, cursorMode: 'inclusive' }),
    ).resolves.toMatchObject({ data: [{ title: 'Post 2' }] });
  });

  it('sorts by any field, ties and empty values included', async () => {
    const { orgId, admin, site } = await setup();
    const created = await addPosts(admin, site.id, 3);

    for (const title of ['Draft A', 'Draft B']) {
      await admin.posts.create({ websiteId: site.id, title, status: 'draft' });
    }

    // Two posts share a publish time; drafts have none and come last.
    await withOrg(orgId, (tx) =>
      tx
        .update(posts)
        .set({ publishedAt: new Date('2026-01-01T00:00:00.000Z') })
        .where(sql`${posts.id} in (${created[0]?.id}, ${created[1]?.id})`),
    );

    const newest = await walk(admin, {
      websiteId: site.id,
      limit: 2,
      sortField: 'publishedAt',
    });

    const oldest = await walk(admin, {
      websiteId: site.id,
      limit: 2,
      sortField: 'publishedAt',
      sortDirection: 'asc',
    });

    const byTitle = await walk(admin, {
      websiteId: site.id,
      limit: 2,
      sortField: 'title',
      sortDirection: 'asc',
    });

    // A tie is in id order, and ids are random.
    expect(newest.slice(0, 1)).toEqual(['Post 3']);
    expect(newest.slice(1, 3).toSorted()).toEqual(['Post 1', 'Post 2']);
    expect(newest.slice(3).toSorted()).toEqual(['Draft A', 'Draft B']);
    expect(oldest.slice(0, 2).toSorted()).toEqual(['Post 1', 'Post 2']);
    expect(oldest.slice(2, 3)).toEqual(['Post 3']);
    expect(oldest).toHaveLength(5);
    expect(byTitle).toEqual(['Draft A', 'Draft B', 'Post 1', 'Post 2', 'Post 3']);
  });

  it('stops counting at 10,000', async () => {
    const { orgId, admin, site } = await setup();

    await withOrg(orgId, (tx) =>
      tx.execute(sql`
        insert into ${posts} (org_id, website_id, id, number, title, slug)
        select ${orgId}, ${site.id}, 'bulk-' || n, n, 'Bulk ' || n, 'bulk-' || n
        from generate_series(1, 10001) as n`),
    );

    await expect(admin.posts.list({ websiteId: site.id, limit: 1 })).resolves.toMatchObject({
      totalCount: 10_000,
      totalCapped: true,
    });
  });
});

let base = '';
let server: ReturnType<ReturnType<typeof createApp>['listen']>;

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server = createApp().listen(0, () => resolve());
  });

  const address = server.address();

  if (!address || typeof address === 'string') throw new Error('not listening on a port');

  base = `http://127.0.0.1:${address.port}/public/v1`;
});

afterAll(() => {
  server.close();
});

const Page = z.object({
  data: z.array(z.object({ title: z.string() })),
  pageInfo: z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullable() }),
  totalCount: z.number(),
});

describe('the website API in keyset pages', () => {
  it('walks published posts by publish time, a page at a time', async () => {
    const { orgId, admin, site } = await setup();
    const { key } = await admin.websiteKeys.replace({ websiteId: site.id });

    await addPosts(admin, site.id, 5);
    await admin.posts.create({ websiteId: site.id, title: 'Hidden', status: 'draft' });
    // Publish times a millisecond apart could tie; the creation order never does.
    await withOrg(orgId, (tx) =>
      tx
        .update(posts)
        .set({ publishedAt: sql`${posts.createdAt}` })
        .where(sql`${posts.publishedAt} is not null`),
    );

    const titles: string[] = [];
    let query = 'limit=2&sortField=publishedAt';

    for (;;) {
      const response = await fetch(`${base}/posts?${query}`, { headers: { 'x-api-key': key } });
      const page = Page.parse(await response.json());

      expect(page.totalCount).toBe(5);
      titles.push(...page.data.map((post) => post.title));

      if (!page.pageInfo.hasNextPage) break;

      query = `limit=2&sortField=publishedAt&cursor=${page.pageInfo.endCursor ?? ''}`;
    }

    expect(titles).toEqual(['Post 5', 'Post 4', 'Post 3', 'Post 2', 'Post 1']);

    // A draft is no place to start from.
    const [draft] = (await admin.posts.list({ websiteId: site.id, status: 'draft' })).data;

    const refused = await fetch(`${base}/posts?cursor=${draft?.id ?? ''}`, {
      headers: { 'x-api-key': key },
    });

    expect(refused.status).toBe(400);
  });
});
