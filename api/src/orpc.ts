import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError, os } from '@orpc/server';
import { withOrg } from '#/db/client.ts';

/** server.ts has verified the session token: `context.member` is the signed-in member. */
const base = os.$context<{ member: PluginMember }>();

const allowed = (action: string, change: boolean) =>
  base.middleware(({ context: { member }, next }) => {
    if (!member.can(action)) {
      throw new ORPCError('FORBIDDEN', { message: `You need the ${action} permission` });
    }

    if (change && !member.canChange()) {
      throw new ORPCError('FORBIDDEN', { message: 'Read-only: this plugin left your plan' });
    }

    return next();
  });

const inOrg = (action: string, change: boolean) =>
  base
    .use(allowed(action, change))
    .use(({ context: { member }, next }) =>
      withOrg(member.orgId, async (tx) => next({ context: { tx } })),
    );

/** Any signed-in member, outside a transaction: for what needs no table. */
export const signedIn = base;

/**
 * A change that calls core: the member holds `action`, outside a transaction, so the handler
 * reads with `withOrg` and calls core after it closes.
 */
export const callsCore = (action: string) => base.use(allowed(action, true));

/** A read: the member holds `action`; `context.tx` is their organisation's transaction. */
export const reads = (action: string) => inOrg(action, false);

/** A change: like `reads`, and refused while the organisation is read-only. */
export const writes = (action: string) => inOrg(action, true);
