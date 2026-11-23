import type * as Sdk from '@erxes/plugin-sdk';

// Core signs portal and customer tokens; tests stand in for it (imported by `vi.mock` factories,
// so nothing here imports the plugin). A portal token is
// `<org id>|<portal id>`, a customer's `Bearer <org id>|<customer id>|<portal id>`, and the
// portal core saves for a website is `portal-<website id>`.

/** Core's `portals` calls as a website makes them. */
export const portalsStandIn = {
  save: async ({ recordId }: { recordId: string }) => ({ id: `portal-${recordId}` }),
  detach: async () => ({ ok: true as const }),
};

/** The SDK with core's token checks standing in: `vi.mock('@erxes/plugin-sdk', …)`. */
export const sdkStandIn = (sdk: typeof Sdk): typeof Sdk => ({
  ...sdk,
  verifyPortalToken: async (token) => {
    const [orgId, portalId] = token?.split('|') ?? [];

    if (!orgId || !portalId) throw new Error('no portal token');

    return { orgId, portalId, keyId: 'key-1' };
  },
  verifyCustomerToken: async (authorization) => {
    const [orgId = '', customerId = '', portalId = ''] = (authorization ?? '')
      .replace('Bearer ', '')
      .split('|');

    return { orgId, customerId, portalId, agentId: null };
  },
});
