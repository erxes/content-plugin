import type { PluginMember } from '@erxes/plugin-sdk';
import { checksPermission } from '@erxes/plugin-sdk/openapi';
import { ORPCError, os } from '@orpc/server';
import { withOrg } from '#/db/client.ts';
import { seesCustomFields, withoutCustomValues } from '#/modules/custom-fields.ts';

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

/** Answers without custom values for a member who may not see them, whatever the procedure. */
const hidesCustomFields = base.middleware(async ({ context: { member }, next }) => {
  const result = await next();

  return seesCustomFields(member)
    ? result
    : { ...result, output: withoutCustomValues(result.output) };
});

const inOrg = (action: string, change: boolean) =>
  checksPermission(
    base.middleware(({ context: { member }, next }) => {
      allowed(member, action, change);

      return withOrg(member.orgId, async (tx) => next({ context: { tx } }));
    }),
    [action],
    { reads: !change },
  );

/** Any signed-in member, outside a transaction: for what needs no table. */
export const signedIn = base.use(
  checksPermission(
    base.middleware(({ next }) => next()),
    [],
    { reads: true },
  ),
);

/** A read: the member holds `action`; `context.tx` is their organisation's transaction. */
export const reads = (action: string) => base.use(hidesCustomFields).use(inOrg(action, false));

/** A change: like `reads`, and refused while the organisation is read-only. */
export const writes = (action: string) => base.use(hidesCustomFields).use(inOrg(action, true));

const outsideTx = (action: string, change: boolean) =>
  base.use(hidesCustomFields).use(
    checksPermission(
      base.middleware(({ context: { member }, next }) => {
        allowed(member, action, change);

        return next();
      }),
      [action],
      { reads: !change },
    ),
  );

/** A read that calls core or waits on slow work, so it runs outside a transaction: it opens its own with `withOrg`. */
export const readsCore = (action: string) => outsideTx(action, false);

/** A change that calls core, so it runs outside a transaction: it opens its own with `withOrg`. */
export const callsCore = (action: string) => outsideTx(action, true);
