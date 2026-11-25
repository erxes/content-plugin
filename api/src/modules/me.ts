import { z } from 'zod';
import { manifest } from '#/core.ts';
import { signedIn } from '#/orpc.ts';
import { isOwner } from './access.ts';

const ALL = manifest.permissions.map((item) => item.action);

/**
 * The signed-in member and the content actions they hold, so the UI hides
 * what the API would refuse. Owners hold every action.
 */
export const me = signedIn
  .route({
    summary:
      "Returns the signed-in member's user id, role, read-only flag and the content permissions they hold",
  })
  .output(
    z.object({
      userId: z.string(),
      role: z.string(),
      readOnly: z.boolean(),
      permissions: z.array(z.string()),
    }),
  )
  .handler(({ context: { member } }) => ({
    userId: member.userId,
    role: member.role,
    readOnly: !member.canChange(),
    permissions: isOwner(member) ? ALL : ALL.filter((action) => member.can(action)),
  }));
