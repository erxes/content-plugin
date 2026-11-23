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
    server = createApp().listen(0, () => resolve());
  });

  const address = server.address();

  if (!address || typeof address === 'string') throw new Error('not listening on a port');

  base = `http://127.0.0.1:${address.port}/public/v1`;
});

afterAll(() => {
  server.close();
});

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId);
  const site = await admin.websites.create({ name: 'Blog', origins: ['https://blog.example.com'] });
  const token = await portalTokenOf(orgId, site.id);
  const { portalId } = await admin.websites.signIn({ id: site.id });

  /** What the signed-in customer follows, signed in to `portal` in core, from `origin`. */
  const follows = async ({
    org = orgId,
    portal = portalId,
    origin,
  }: { org?: string; portal?: string; origin?: string } = {}) => {
    const response = await fetch(`${base}/subscriptions`, {
      headers: {
        'x-portal-token': token,
        authorization: `Bearer ${org}|cus-ann|${portal}`,
        ...(origin ? { origin } : {}),
      },
    });

    return response.status;
  };

  return { site, follows };
};

describe("a customer's token on the website API", () => {
  it("opens the portal's website only when core signed the customer in to that portal", async () => {
    const { follows } = await setup();

    await expect(follows()).resolves.toBe(200);
    // Signed in to another portal, or in another organisation.
    await expect(follows({ portal: 'portal-other' })).resolves.toBe(401);
    await expect(follows({ org: newOrg() })).resolves.toBe(401);
  });

  it("comes from the website's web addresses, or from an app or a server", async () => {
    const { follows } = await setup();

    await expect(follows({ origin: 'https://blog.example.com' })).resolves.toBe(200);
    await expect(follows({ origin: 'https://elsewhere.example.com' })).resolves.toBe(403);
  });
});
