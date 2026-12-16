import { foreignKey, integer, primaryKey, text, unique } from 'drizzle-orm/pg-core';
import { createdAt, emptyTextArray, id, orgId, updatedAt } from '../columns.ts';
import { table } from '../table.ts';

/**
 * What a member may do in content, kept by the plugin rather than core's roles (`modules/team/`).
 * Every organisation starts with the newsroom's roles; Admin holds everything and can't change.
 * A role applies on every website.
 */
export const roles = table(
  'roles',
  {
    id: id(),
    orgId: orgId(),
    /** A ready-made role's key (`editor`); null for one an admin added. */
    key: text(),
    name: text().notNull(),
    description: text().notNull().default(''),
    /** Content's actions (`content.post.approve`), as `PERMISSIONS` names them. */
    permissions: text().array().notNull().default(emptyTextArray),
    /** Its column in the Roles table, left to right. */
    position: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // Members reference (org_id, id). A constraint, not an index, so it exists before their key.
    unique('content_roles_org_id_key').on(t.orgId, t.id),
    unique('content_roles_org_key_key').on(t.orgId, t.key),
  ],
);

/**
 * A core team member's place in content: their role, and the languages they write in. A member
 * without a row may do nothing in content, unless they own the organisation.
 */
export const teamMembers = table(
  'team_members',
  {
    orgId: orgId(),
    /** Core's team member. */
    userId: text().notNull(),
    roleId: text().notNull(),
    /** The languages they see and write in, by code; none: every language. */
    languages: text().array().notNull().default(emptyTextArray),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ name: 'content_team_members_pkey', columns: [t.orgId, t.userId] }),
    foreignKey({
      name: 'content_team_members_role_fkey',
      columns: [t.orgId, t.roleId],
      foreignColumns: [roles.orgId, roles.id],
    }),
  ],
);
