import { asc } from 'drizzle-orm';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { roles } from '#/db/schema/team.ts';

/**
 * The actions a role can grant, as rows of the Roles table in this order. Languages are each
 * member's, not a role's; importing from an old site stays with owners.
 */
export const ROLE_ACTIONS = [
  PERMISSIONS.view,
  PERMISSIONS.submit,
  PERMISSIONS.publish,
  PERMISSIONS.edit,
  PERMISSIONS.approve,
  PERMISSIONS.allAuthors,
  PERMISSIONS.customFields,
  PERMISSIONS.delete,
  PERMISSIONS.manage,
  PERMISSIONS.comments,
  PERMISSIONS.allFiles,
  PERMISSIONS.files,
  PERMISSIONS.downloadFiles,
  PERMISSIONS.banners,
  PERMISSIONS.team,
  PERMISSIONS.reports,
  PERMISSIONS.activity,
] as const;

/** The role that holds every action, always: it can't change or go. */
export const ADMIN = 'admin';

/** The newsroom's roles every organisation starts with, in the Roles table's order. */
const DEFAULT_ROLES: {
  key: string;
  name: string;
  description: string;
  permissions: string[];
}[] = [
  {
    key: 'writer_review',
    name: 'Writer · needs approval',
    description: 'Writes posts. An editor must approve them before they go live.',
    permissions: [
      PERMISSIONS.view,
      PERMISSIONS.submit,
      PERMISSIONS.edit,
      PERMISSIONS.customFields,
      PERMISSIONS.allFiles,
    ],
  },
  {
    key: 'writer_direct',
    name: 'Writer · publishes directly',
    description: 'Writes and publishes their own posts without review.',
    permissions: [
      PERMISSIONS.view,
      PERMISSIONS.publish,
      PERMISSIONS.edit,
      PERMISSIONS.customFields,
      PERMISSIONS.allFiles,
    ],
  },
  {
    key: 'editor',
    name: 'Editor',
    description: "Approves, edits and deletes every writer's posts.",
    permissions: [
      PERMISSIONS.view,
      PERMISSIONS.publish,
      PERMISSIONS.edit,
      PERMISSIONS.approve,
      PERMISSIONS.allAuthors,
      PERMISSIONS.customFields,
      PERMISSIONS.delete,
      PERMISSIONS.comments,
      PERMISSIONS.allFiles,
      PERMISSIONS.files,
      PERMISSIONS.downloadFiles,
      PERMISSIONS.reports,
      PERMISSIONS.activity,
    ],
  },
  {
    key: 'ad_manager',
    name: 'Ad manager',
    description: 'Runs banners and sends their report to advertisers.',
    permissions: [
      PERMISSIONS.view,
      PERMISSIONS.banners,
      PERMISSIONS.customFields,
      PERMISSIONS.allFiles,
    ],
  },
  {
    key: ADMIN,
    name: 'Admin',
    description: 'Everything editors do, plus website settings, banners, members and roles.',
    permissions: [...ROLE_ACTIONS],
  },
];

/** What a role grants: Admin everything, as new actions arrive too; another what it lists. */
export const grantsOf = (role: { key: string | null; permissions: string[] }) =>
  role.key === ADMIN ? [...ROLE_ACTIONS] : role.permissions;

/** The organisation's roles, left to right, made from `DEFAULT_ROLES` the first time. */
export const rolesOf = async (tx: Tx, orgId: string) => {
  const found = await tx.select().from(roles).orderBy(asc(roles.position), asc(roles.createdAt));

  if (found.length) return found;

  await tx
    .insert(roles)
    .values(DEFAULT_ROLES.map((role, position) => ({ ...role, orgId, position })))
    .onConflictDoNothing();

  return tx.select().from(roles).orderBy(asc(roles.position), asc(roles.createdAt));
};
