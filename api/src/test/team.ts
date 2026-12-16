import type { NotificationInput } from '@erxes/core-contract';
import { PERMISSIONS } from '#/core.ts';
import type * as CoreModule from '#/core.ts';
import { inOrder } from '#/sequence.ts';
import type { clientAs } from './clients.ts';
import { portalsStandIn } from './portals.ts';

/** Core's team and inbox in a test: who holds which action, and each notification sent. */
export interface Team {
  members: { id: string; role: string; permissions: string[] }[];
  sent: NotificationInput[];
}

/**
 * `#/core.ts` with core's users and notifications played by `team`, for a test's
 * `vi.mock('#/core.ts', …)`. Owners hold every action, as in core.
 */
export const coreWithTeam = async (original: () => Promise<typeof CoreModule>, team: Team) => ({
  ...(await original()),
  core: {
    forOrg: () => ({
      portals: portalsStandIn,
      users: {
        list: async ({ permission, ids }: { permission?: string; ids?: string }) => ({
          data: team.members
            .filter(
              (user) =>
                !permission || user.role === 'owner' || user.permissions.includes(permission),
            )
            .filter((user) => !ids || ids.split(',').includes(user.id))
            .map(({ id, role }) => ({ id, role })),
          pageInfo: { hasNextPage: false, endCursor: null },
        }),
      },
      notifications: {
        create: async (input: NotificationInput) => {
          team.sent.push(input);

          return { created: input.userIds.length, skipped: 0 };
        },
      },
    }),
  },
});

/**
 * Gives `team`'s members content roles, as an admin does on the Members page: an editor for one
 * who approves on everyone's posts, else a writer whose posts wait for review. Owners need none.
 */
export const seatTeam = async (admin: ReturnType<typeof clientAs>, team: Team) => {
  const { roles } = await admin.roles.list({});
  const idOf = (key: string) => roles.find((role) => role.key === key)?.id ?? '';

  await inOrder(
    team.members.filter((member) => member.role !== 'owner'),
    (member) =>
      admin.team.set({
        userId: member.id,
        roleId: idOf(
          member.permissions.includes(PERMISSIONS.approve) &&
            member.permissions.includes(PERMISSIONS.allAuthors)
            ? 'editor'
            : 'writer_review',
        ),
      }),
  );
};
