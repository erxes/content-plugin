import type { PluginMember } from '@erxes/plugin-sdk';
import { createRouterClient } from '@orpc/server';
import { manifest } from '#/core.ts';
import { router } from '#/router.ts';

/** Every content permission, as a full role holds them. */
export const ALL_PERMISSIONS = manifest.permissions.map((item) => item.action);

interface As {
  permissions?: string[];
  userId?: string;
  role?: string;
}

/** The typed client the UI uses, served in-process as this member. */
export const clientAs = (
  orgId: string,
  { permissions = ALL_PERMISSIONS, userId = `user-${orgId}`, role = 'member' }: As = {},
) => {
  const member: PluginMember = {
    userId,
    orgId,
    role,
    permissions,
    can: (action) => permissions.includes(action),
    tier: 'pro',
    access: 'full',
    canChange: () => true,
  };

  return createRouterClient(router, { context: { member } });
};

/** A unique organisation id per test, so tests in one file never see each other's rows. */
export const newOrg = () => `org-${crypto.randomUUID()}`;
