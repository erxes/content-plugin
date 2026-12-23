import type * as Sdk from '@erxes/plugin-sdk';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import type * as CoreModule from '#/core.ts';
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
    server = createApp().listen(0, '127.0.0.1', () => resolve());
  });

  const address = server.address();

  if (!address || typeof address === 'string') throw new Error('not listening on a port');

  base = `http://127.0.0.1:${address.port}`;
});

afterAll(() => {
  server.close();
});

const BLOG = 'https://blog.example.com';

/** A call to the app with these headers; the status, and the CORS header it answered with. */
const ask = async (path: string, headers: Record<string, string>, init: RequestInit = {}) => {
  const response = await fetch(`${base}${path}`, { ...init, headers });

  return { status: response.status, cors: response.headers.get('access-control-allow-origin') };
};

/** Adds a post on the portal API with these headers. */
const addPost = (headers: Record<string, string>) =>
  ask(
    '/portal/v1/posts',
    { 'content-type': 'application/json', ...headers },
    { method: 'POST', body: JSON.stringify({ title: 'Hello' }) },
  );

const setup = async (portalAccess: 'read' | 'write' = 'read') => {
  const orgId = newOrg();
  const admin = clientAs(orgId);
  const site = await admin.websites.create({ name: 'Blog', portalAccess });
  const token = await portalTokenOf(orgId, site.id);
  const { portalId } = await admin.websites.signIn({ id: site.id });

  /** A publishable key's token, traded by a browser on `origin` (or by an app, without). */
  const publishable = (origin?: string) =>
    `${orgId}|${portalId}|publishable${origin ? `|${origin}` : ''}`;

  /** What the signed-in customer follows, signed in to `portal` in core, from `origin`. */
  const follows = async ({
    org = orgId,
    portal = portalId,
    portalToken = token,
    origin,
  }: { org?: string; portal?: string; portalToken?: string; origin?: string } = {}) =>
    (
      await ask('/portal/v1/subscriptions', {
        'x-portal-token': portalToken,
        authorization: `Bearer ${org}|cus-ann|${portal}`,
        ...(origin ? { origin } : {}),
      })
    ).status;

  return { orgId, websiteId: site.id, portalId, token, publishable, follows };
};

describe("a customer's token on the website API", () => {
  it("opens the portal's website only when core signed the customer in to that portal", async () => {
    const { follows } = await setup();

    await expect(follows()).resolves.toBe(200);
    // Signed in to another portal, or in another organisation.
    await expect(follows({ portal: 'portal-other' })).resolves.toBe(401);
    await expect(follows({ org: newOrg() })).resolves.toBe(401);
  });

  it('comes from a browser only with a publishable key traded on that web address', async () => {
    const { follows, publishable } = await setup();

    await expect(follows({ portalToken: publishable(BLOG), origin: BLOG })).resolves.toBe(200);
    await expect(
      follows({ portalToken: publishable(BLOG), origin: 'https://elsewhere.example.com' }),
    ).resolves.toBe(403);
    // A secret key's token never works from a browser.
    await expect(follows({ origin: BLOG })).resolves.toBe(403);
    // A mobile app: the publishable key's token, no origin.
    await expect(follows({ portalToken: publishable() })).resolves.toBe(200);
  });

  it("needs the customer's token for what they follow", async () => {
    const { token } = await setup();

    await expect(
      ask('/portal/v1/subscriptions', { 'x-portal-token': token }),
    ).resolves.toMatchObject({ status: 401 });
  });
});

describe('the portal API', () => {
  it('answers a browser with a publishable key from its own address, with CORS', async () => {
    const { publishable } = await setup();

    await expect(
      ask('/portal/v1/posts', { 'x-portal-token': publishable(BLOG), origin: BLOG }),
    ).resolves.toEqual({ status: 200, cors: BLOG });
    await expect(
      ask('/portal/v1/posts', {
        'x-portal-token': publishable(BLOG),
        origin: 'https://evil.example.com',
      }),
    ).resolves.toMatchObject({ status: 403 });
  });

  it("adds content from an app only as a signed-in customer; the website's own from its server", async () => {
    const { orgId, portalId, token, publishable } = await setup('write');

    await expect(
      addPost({ 'x-portal-token': publishable(BLOG), origin: BLOG }),
    ).resolves.toMatchObject({ status: 403 });
    await expect(
      addPost({
        'x-portal-token': publishable(BLOG),
        origin: BLOG,
        authorization: `Bearer ${orgId}|cus-ann|${portalId}`,
      }),
    ).resolves.toMatchObject({ status: 200 });
    await expect(addPost({ 'x-portal-token': token })).resolves.toMatchObject({ status: 200 });
  });

  it('still answers at its old address while websites move', async () => {
    const { token } = await setup();

    await expect(ask('/public/v1/posts', { 'x-portal-token': token })).resolves.toMatchObject({
      status: 200,
    });
  });
});

describe('a mobile app with a signed-in customer', () => {
  it('stops following with a DELETE that has no body, as many mobile HTTP clients send it', async () => {
    const { orgId, websiteId, portalId, publishable } = await setup();
    const news = await clientAs(orgId).categories.create({ websiteId, name: 'News' });

    // The app's calls: a publishable key's token, the customer's token, no `Origin`.
    const headers = {
      'x-portal-token': publishable(),
      authorization: `Bearer ${orgId}|cus-ann|${portalId}`,
    };

    /** What the customer follows after this call. */
    const follows = async (method: string, query = '', body?: { categoryId?: string }) => {
      const response = await fetch(`${base}/portal/v1/subscriptions${query}`, {
        method,
        headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });

      return { status: response.status, body: await response.json() };
    };

    await follows('PUT', '', {});
    await follows('PUT', '', { categoryId: news.id });
    await expect(follows('DELETE', `?categoryId=${news.id}`)).resolves.toEqual({
      status: 200,
      body: [{ categoryId: null, email: false }],
    });
    await expect(follows('DELETE')).resolves.toEqual({ status: 200, body: [] });
    // A body still works, as browsers send it.
    await follows('PUT', '', { categoryId: news.id });
    await expect(follows('DELETE', '', { categoryId: news.id })).resolves.toEqual({
      status: 200,
      body: [],
    });
  });

  it('limits each signed-in customer on their own, though carriers put many on one address', async () => {
    const { orgId, portalId, publishable } = await setup('write');

    const as = (customerId: string) =>
      addPost({
        'x-portal-token': publishable(),
        authorization: `Bearer ${orgId}|${customerId}|${portalId}`,
      });

    // A publishable key's caller makes 30 changes a minute; Ann uses all of hers.
    for (let made = 0; made < 30; made += 1) {
      await expect(as('cus-ann')).resolves.toMatchObject({ status: 200 });
    }

    await expect(as('cus-ann')).resolves.toMatchObject({ status: 429 });
    await expect(as('cus-bob')).resolves.toMatchObject({ status: 200 });
  });
});
