import { readsByPost } from '@erxes/core-contract/common';
import type { PluginMember } from '@erxes/plugin-sdk';
import { checksPermission } from '@erxes/plugin-sdk/openapi';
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

/** The API document names `action` on each route, so the assistant offers it only to who holds it. */
const inOrg = (action: string, change: boolean) =>
  checksPermission(
    base.middleware(({ context: { member }, next }) => {
      allowed(member, action, change);

      return withOrg(member.orgId, async (tx) => next({ context: { tx } }));
    }),
    [action],
  );

/** Any signed-in member, outside a transaction: a read of what needs no table. */
export const signedIn = base.route({ spec: readsByPost });

/**
 * A read: the member holds `action`; `context.tx` is their organisation's transaction. The API
 * document marks it a read (`readsByPost`), so agents and MCP clients run it without asking.
 */
export const reads = (action: string) =>
  base.route({ spec: readsByPost }).use(inOrg(action, false));

/** A change: like `reads`, and refused while the organisation is read-only. */
export const writes = (action: string) => base.use(inOrg(action, true));

/** A change that calls core, so it runs outside a transaction: it opens its own with `withOrg`. */
export const callsCore = (action: string) =>
  base.use(
    checksPermission(
      base.middleware(({ context: { member }, next }) => {
        allowed(member, action, true);

        return next();
      }),
      [action],
    ),
  );
