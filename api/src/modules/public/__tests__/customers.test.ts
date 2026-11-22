import type * as Sdk from '@erxes/plugin-sdk';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import type * as CoreModule from '#/core.ts';
import { createApp } from '#/server.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

// A website saved in core is `core-<its id>`.
vi.mock('#/core.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof CoreModule>()),
  core: {
    forOrg: () => ({
      websites: {
        save: async ({ recordId }: { recordId: string }) => ({ id: `core-${recordId}` }),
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

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId);
  const site = await admin.websites.create({ name: 'Blog', origins: ['https://blog.example.com'] });
  const { key } = await admin.websiteKeys.replace({ websiteId: site.id, access: 'read' });
  const { coreWebsiteId } = await admin.websites.signIn({ id: site.id });

  /** What the signed-in customer follows, signed in to `website` in core, from `origin`. */
  const follows = async ({
    org = orgId,
    website = coreWebsiteId,
    origin,
  }: { org?: string; website?: string; origin?: string } = {}) => {
    const response = await fetch(`${base}/subscriptions`, {
      headers: {
        'x-api-key': key,
        authorization: `Bearer ${org}|cus-ann|${website}`,
        ...(origin ? { origin } : {}),
      },
    });

    return response.status;
  };

  return { site, follows };
};

describe("a customer's token on the website API", () => {
  it("opens the key's website only when core signed the customer in to it", async () => {
    const { follows } = await setup();

    await expect(follows()).resolves.toBe(200);
    // Signed in to another website (another plugin's too), or in another organisation.
    await expect(follows({ website: 'core-other' })).resolves.toBe(401);
    await expect(follows({ org: newOrg() })).resolves.toBe(401);
  });

  it("comes from the website's web addresses, or from an app or a server", async () => {
    const { follows } = await setup();

    await expect(follows({ origin: 'https://blog.example.com' })).resolves.toBe(200);
    await expect(follows({ origin: 'https://elsewhere.example.com' })).resolves.toBe(403);
  });
});
