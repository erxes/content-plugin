import type * as Sdk from '@erxes/plugin-sdk';
import type { DeliveredEvent } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type * as CoreModule from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { subscriptions } from '#/db/schema/subscriptions.ts';
import { lockWebsite } from '#/modules/access.ts';
import { applyCustomerEvent } from '#/modules/customer-events.ts';
import { notifySubscribers } from '#/modules/posts/notify.ts';
import { createPost } from '#/modules/posts/service.ts';
import { createApp } from '#/server.ts';
import { clientAs, eventsOf, jobsOf, newOrg } from '#/test/clients.ts';

const core = vi.hoisted(() => ({
  sent: [] as { customerIds: string[]; channels: string[]; body?: string; dedupeKey?: string }[],
  /** Customers core no longer has. */
  gone: new Set<string>(),
}));

// Core's customer inbox: each call is kept; one naming a customer it lacks is refused whole.
// A website saved in core is `core-<its id>`.
vi.mock('#/core.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof CoreModule>()),
  core: {
    forOrg: () => ({
      websites: {
        save: async ({ recordId }: { recordId: string }) => ({ id: `core-${recordId}` }),
      },
      customerNotifications: {
        create: async (input: (typeof core.sent)[number]) => {
          if (input.customerIds.some((id) => core.gone.has(id))) {
            throw new ORPCError('INVALID_RECIPIENT', { status: 400 });
          }

          core.sent.push(input);

          return { created: input.customerIds.length, skipped: 0 };
        },
      },
    }),
  },
}));

// A customer token is `<org id>|<customer id>|<core website id>` here; core signs real ones.
vi.mock('@erxes/plugin-sdk', async (importOriginal) => ({
  ...(await importOriginal<typeof Sdk>()),
  verifyCustomerToken: async (authorization: string) => {
    const [orgId = '', customerId = '', websiteId = ''] = authorization
      .replace('Bearer ', '')
      .split('|');

    return { orgId, customerId, websiteId };
  },
}));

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

beforeEach(() => {
  core.sent = [];
  core.gone = new Set();
});

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'ann' });
  const site = await admin.websites.create({ name: 'Blog' });

  await admin.websites.update({
    id: site.id,
    publicUrl: 'https://blog.example.com',
    origins: ['https://blog.example.com'],
  });

  const { coreWebsiteId } = await admin.websites.signIn({ id: site.id });

  const news = await admin.categories.create({ websiteId: site.id, name: 'News' });
  const events = await admin.categories.create({ websiteId: site.id, name: 'Events' });
  const { key } = await admin.websiteKeys.replace({ websiteId: site.id, access: 'read' });

  /** The website API as this customer (or signed out), signed in to the website in core. */
  const asCustomer = (customerId?: string) => async (method: string, body?: unknown) => {
    const response = await fetch(`${base}/subscriptions`, {
      method,
      headers: {
        'x-api-key': key,
        'content-type': 'application/json',
        ...(customerId ? { authorization: `Bearer ${orgId}|${customerId}|${coreWebsiteId}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    return { status: response.status, body: await response.json() };
  };

  const follow = (customerId: string, rows: { categoryId?: string; email?: boolean }[]) =>
    withOrg(orgId, (tx) =>
      tx
        .insert(subscriptions)
        .values(
          rows.map((row) => ({ orgId, websiteId: site.id, customerId, email: false, ...row })),
        ),
    );

  return { orgId, admin, site, news, events, asCustomer, follow };
};

describe('following a website', () => {
  it('lets a signed-in customer follow the website or a category, with or without email', async () => {
    const { site, news, asCustomer, admin } = await setup();
    const ann = asCustomer('cus-ann');

    await expect(asCustomer()('GET')).resolves.toMatchObject({ status: 401 });
    await expect(ann('PUT', {})).resolves.toEqual({
      status: 200,
      body: [{ categoryId: null, email: false }],
    });
    await expect(ann('PUT', { categoryId: news.id, email: true })).resolves.toMatchObject({
      body: [
        { categoryId: null, email: false },
        { categoryId: news.id, email: true },
      ],
    });
    // Following again changes the email choice.
    await expect(ann('PUT', {})).resolves.toMatchObject({ body: { length: 2 } });

    const elsewhere = await admin.websites.create({ name: 'Shop' });
    const theirs = await admin.categories.create({ websiteId: elsewhere.id, name: 'Sale' });

    await expect(ann('PUT', { categoryId: theirs.id })).resolves.toMatchObject({ status: 404 });
    await expect(ann('DELETE', {})).resolves.toEqual({
      status: 200,
      body: [{ categoryId: news.id, email: true }],
    });
    await expect(admin.subscriptions.reach({ websiteId: site.id })).resolves.toEqual({
      customers: 0,
    });
    await expect(
      admin.subscriptions.reach({ websiteId: site.id, categoryIds: [news.id] }),
    ).resolves.toEqual({ customers: 1 });
  });
});

describe('a post going live', () => {
  it('is queued once, when it first goes live; a scheduled one waits for the schedule job', async () => {
    const { orgId, admin, site, follow } = await setup();
    const draft = await admin.posts.create({ websiteId: site.id, title: 'Draft' });

    const posting = async () =>
      (await jobsOf(orgId)).filter((job) => job.name !== 'websites.save-in-core');

    expect(await posting()).toEqual([]);

    const live = await admin.posts.create({
      websiteId: site.id,
      title: 'Live',
      status: 'published',
    });

    const at = new Date(Date.now() + 3_600_000);

    const later = await admin.posts.create({
      websiteId: site.id,
      title: 'Later',
      status: 'scheduled',
      scheduledAt: at,
    });

    await admin.posts.create({
      websiteId: site.id,
      title: 'Quiet',
      status: 'published',
      notifySubscribers: false,
    });
    await admin.posts.setStatus({ ids: [draft.id], status: 'published' });
    // Unpublished and published again: it went out already.
    await admin.posts.setStatus({ ids: [live.id], status: 'draft' });
    await admin.posts.setStatus({ ids: [live.id], status: 'published' });

    expect(await posting()).toEqual([
      { name: 'posts.notify-subscribers', payload: { postId: live.id }, runAt: null },
      { name: 'posts.settle-schedule', payload: {}, runAt: at.toISOString() },
      { name: 'posts.notify-subscribers', payload: { postId: draft.id }, runAt: null },
    ]);

    // A post still waiting for its time sends nothing.
    await follow('cus-site', [{}]);
    await notifySubscribers(orgId, later.id);
    expect(core.sent).toEqual([]);

    // Deleted before its job ran: the job finishes and sends nothing.
    await admin.posts.removeMany({ ids: [live.id] });
    await notifySubscribers(orgId, live.id);
    expect(core.sent).toEqual([]);
  });

  it("reaches the website's and its categories' followers once, by email when they asked", async () => {
    const { orgId, admin, site, news, events, follow } = await setup();

    await follow('cus-site', [{}]);
    await follow('cus-news', [{ categoryId: news.id, email: true }]);
    await follow('cus-both', [{ email: false }, { categoryId: news.id, email: true }]);
    await follow('cus-events', [{ categoryId: events.id }]);

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Opening hours',
      slug: 'opening-hours',
      excerpt: 'We open at 9.',
      categoryIds: [news.id],
      status: 'published',
    });

    await notifySubscribers(orgId, post.id);

    expect(core.sent).toEqual([
      expect.objectContaining({ customerIds: ['cus-both', 'cus-news'], channels: ['email'] }),
      expect.objectContaining({ customerIds: ['cus-site'], channels: [] }),
    ]);
    expect(core.sent[0]).toMatchObject({
      body: 'We open at 9.\n\nhttps://blog.example.com/posts/' + post.id,
      dedupeKey: `post:${post.id}`,
      // It shows on this website only.
      websiteId: `core-${site.id}`,
    });
    expect((await eventsOf(orgId)).at(-1)).toMatchObject({
      type: 'content.post.notified',
      entityId: post.id,
      payload: { created: 3 },
    });

    // Core runs a job again after a lost answer: nothing goes twice.
    await notifySubscribers(orgId, post.id);
    expect(core.sent).toHaveLength(2);
  });

  it('drops a subscriber core no longer has, and still reaches the rest', async () => {
    const { orgId, admin, site, follow } = await setup();

    await follow('cus-a', [{}]);
    await follow('cus-gone', [{}]);
    await follow('cus-b', [{}]);
    core.gone.add('cus-gone');

    const post = await admin.posts.create({ websiteId: site.id, title: 'Hi', status: 'published' });

    await notifySubscribers(orgId, post.id);

    expect(core.sent.flatMap((call) => call.customerIds).toSorted()).toEqual(['cus-a', 'cus-b']);

    const left = await withOrg(orgId, (tx) => tx.select().from(subscriptions));

    expect(left.map((row) => row.customerId).toSorted()).toEqual(['cus-a', 'cus-b']);
  });
});

/** An event as core delivers it to `/api/events`. */
const delivered = (
  orgId: string,
  type: string,
  subjectId: string,
  payload: Record<string, unknown> = {},
): DeliveredEvent => {
  const now = new Date().toISOString();

  return {
    id: `event-${type}`,
    type,
    organizationId: orgId,
    createdAt: now,
    data: {
      id: `event-${type}`,
      source: 'core',
      type,
      version: 1,
      payload,
      summary: null,
      link: null,
      occurredAt: now,
      createdAt: now,
      subjectType: 'customer',
      subjectId,
      entityType: null,
      entityId: null,
      actorType: 'system',
      actorId: null,
    },
  };
};

describe("core's customer events", () => {
  it('moves follows on a merge, keeping one of each, and ends them on a deletion', async () => {
    const { orgId, news, follow } = await setup();

    await follow('cus-kept', [{}]);
    await follow('cus-old', [{ email: true }, { categoryId: news.id }]);

    await applyCustomerEvent(
      delivered(orgId, 'core.customer.merged', 'cus-kept', { mergedIds: ['cus-old'] }),
    );

    const rows = () =>
      withOrg(orgId, (tx) =>
        tx
          .select({
            customerId: subscriptions.customerId,
            categoryId: subscriptions.categoryId,
            email: subscriptions.email,
          })
          .from(subscriptions)
          .orderBy(subscriptions.categoryId),
      );

    expect(await rows()).toEqual([
      { customerId: 'cus-kept', categoryId: news.id, email: false },
      { customerId: 'cus-kept', categoryId: null, email: true },
    ]);

    await applyCustomerEvent(delivered(orgId, 'core.customer.deleted', 'cus-kept'));

    expect(await rows()).toEqual([]);
  });

  it("keeps a deleted customer's posts, written by a customer no longer named, once", async () => {
    const { orgId, admin, site } = await setup();

    const written = await withOrg(orgId, async (tx) =>
      createPost(
        tx,
        await lockWebsite(tx, site.id),
        { title: 'Letter', status: 'draft' },
        {
          kind: 'customer',
          id: 'cus-gone',
        },
      ),
    );

    const deleted = delivered(orgId, 'core.customer.deleted', 'cus-gone');

    await expect(applyCustomerEvent(deleted)).resolves.toBe(1);
    // Core retries a delivery until it is answered: the second one changes nothing.
    await expect(applyCustomerEvent(deleted)).resolves.toBe(0);

    await expect(admin.posts.get({ id: written.id })).resolves.toMatchObject({
      post: { title: 'Letter', authorKind: 'customer', authorId: null },
    });
    await expect(admin.posts.ofCustomer({ customerId: 'cus-gone' })).resolves.toEqual({
      posts: [],
      totalCount: 0,
    });
  });
});
