import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError, os } from '@orpc/server';
import { withOrg } from '#/db/client.ts';

/** server.ts has verified the session token: `context.member` is the signed-in member. */
const base = os.$context<{ member: PluginMember }>();

const allowed = (member: PluginMember, action: string, change: boolean) => {
  if (!member.can(action)) {
    throw new ORPCError('FORBIDDEN', { message: `You need the ${action} permission` });
  }

  if (change && !member.canChange()) {
    throw new ORPCError('FORBIDDEN', { message: 'Read-only: this plugin left your plan' });
  }
};

const inOrg = (action: string, change: boolean) =>
  base.middleware(({ context: { member }, next }) => {
    allowed(member, action, change);

    return withOrg(member.orgId, async (tx) => next({ context: { tx } }));
  });

/** Any signed-in member, outside a transaction: for what needs no table. */
export const signedIn = base;

/** A read: the member holds `action`; `context.tx` is their organisation's transaction. */
export const reads = (action: string) => base.use(inOrg(action, false));

/** A change: like `reads`, and refused while the organisation is read-only. */
export const writes = (action: string) => base.use(inOrg(action, true));

/** A change that calls core, so it runs outside a transaction: it opens its own with `withOrg`. */
export const callsCore = (action: string) =>
  base.use(({ context: { member }, next }) => {
    allowed(member, action, true);

    return next();
  });
