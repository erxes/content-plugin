import type * as Sdk from '@erxes/plugin-sdk';

// Core signs portal and customer tokens; tests stand in for it (imported by `vi.mock` factories,
// so nothing here imports the plugin). A portal token is `<org id>|<portal id>` for a secret
// portal key's, or `<org id>|<portal id>|publishable[|<origin>]` for a publishable key's
// (traded by a browser at that origin, or by an app); a customer's is
// `Bearer <org id>|<customer id>|<portal id>[|<agent id>]`; and the new portal core makes for a
// website is `portal-<website id>`.

/** Core's `portals` calls as a website makes them, in an organisation with no other portals. */
export const portalsStandIn = {
  list: async () => ({ data: [] }),
  save: async ({ recordId }: { recordId: string }) => ({ id: `portal-${recordId}` }),
  detach: async () => ({ ok: true as const }),
};

const verifyPortalToken: typeof Sdk.verifyPortalToken = async (token) => {
  const [orgId, portalId, kind = 'secret', origin] = token?.split('|') ?? [];

  if (!orgId || !portalId || (kind !== 'secret' && kind !== 'publishable')) {
    throw new Error('no portal token');
  }

  return { orgId, portalId, keyId: 'key-1', kind, origin: origin ?? null };
};

const verifyCustomerToken: typeof Sdk.verifyCustomerToken = async (authorization) => {
  const [orgId = '', customerId = '', portalId = '', agentId] = (authorization ?? '')
    .replace('Bearer ', '')
    .split('|');

  return { orgId, customerId, portalId, agentId: agentId ?? null };
};

/** The SDK with core's token checks standing in: `vi.mock('@erxes/plugin-sdk', …)`. */
export const sdkStandIn = (sdk: typeof Sdk): typeof Sdk => ({
  ...sdk,
  verifyPortalToken,
  verifyCustomerToken,
  // The SDK's own checks, on these tokens.
  verifyPortalRequest: async (input) => {
    const key = input.portalToken
      ? await verifyPortalToken(input.portalToken, { coreUrl: '' }).catch(() => {
          throw new sdk.PortalRequestError(401, 'UNAUTHORIZED', 'Invalid portal token');
        })
      : null;

    const customer = input.authorization
      ? await verifyCustomerToken(input.authorization, { coreUrl: '' })
      : null;

    return sdk.portalRequestOf(input, { key, customer });
  },
});
