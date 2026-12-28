import { ORPCError } from '@orpc/server';
import { count, eq, max } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { roles, teamMembers } from '#/db/schema/team.ts';
import { reads, writes } from '#/orpc.ts';
import { isOwner } from '../access.ts';
import { trackFields } from '../activity.ts';
import { memberObject, recordActivity, recordChanges } from '../activity-log/record.ts';
import { Id, Language } from '../inputs.ts';
import { actionsOf } from './rights.ts';
import { ADMIN, grantsOf, ROLE_ACTIONS, rolesOf } from './roles.ts';

const Role = z.object({
  id: z.string(),
  /** A ready-made role's key; null for one an admin added, which alone can be renamed or removed. */
  key: z.string().nullable(),
  name: z.string(),
  description: z.string(),
  permissions: z.array(z.string()),
  /** How many members have it. */
  members: z.number(),
});

const Member = z.object({
  userId: z.string(),
  roleId: z.string(),
  /** The languages they write in; none: every language. */
  languages: z.array(z.string()),
});

/** The role, or NOT_FOUND. */
const roleById = async (tx: Tx, id: string) => {
  const [role] = await tx.select().from(roles).where(eq(roles.id, id));

  if (!role) throw new ORPCError('NOT_FOUND', { message: 'No such role' });

  return role;
};

/** The roles, left to right, each with what it grants and how many members have it. */
const list = reads(PERMISSIONS.team)
  .route({
    summary:
      "Lists content's roles, left to right: what each may do on every website and how many members have it",
  })
  .input(z.object({}))
  .output(z.object({ roles: z.array(Role), actions: z.array(z.string()) }))
  .handler(async ({ context: { tx, member } }) => {
    const all = await rolesOf(tx, member.orgId);

    const counts = await tx
      .select({ roleId: teamMembers.roleId, total: count() })
      .from(teamMembers)
      .groupBy(teamMembers.roleId);

    const totals = new Map(counts.map((row) => [row.roleId, row.total]));

    return {
      roles: all.map((role) => ({
        id: role.id,
        key: role.key,
        name: role.name,
        description: role.description,
        permissions: grantsOf(role),
        members: totals.get(role.id) ?? 0,
      })),
      actions: [...ROLE_ACTIONS],
    };
  });

const RoleFields = {
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).optional(),
  permissions: z.array(z.enum(ROLE_ACTIONS)).max(ROLE_ACTIONS.length),
};

/** A role as the activity log names it: every website shares it. */
const objectOf = ({ id, name }: { id: string; name: string }) => ({
  websiteId: null,
  objectType: 'role' as const,
  objectId: id,
  objectName: name,
});

/** A new role, on the right, as an admin builds it: often a copy of another, changed. */
const create = writes(PERMISSIONS.team)
  .route({ summary: 'Adds a content role with the actions it grants on every website' })
  .input(z.object(RoleFields))
  .output(Role)
  .handler(async ({ input, context: { tx, member } }) => {
    await rolesOf(tx, member.orgId);

    const [last] = await tx.select({ position: max(roles.position) }).from(roles);

    const [role] = await tx
      .insert(roles)
      .values({
        orgId: member.orgId,
        name: input.name,
        description: input.description ?? '',
        permissions: [...new Set(input.permissions)],
        position: (last?.position ?? 0) + 1,
      })
      .returning();

    if (!role) throw new Error('The role was not saved');

    await recordActivity(tx, member, [{ ...objectOf(role), action: 'created' }]);

    return { ...role, members: 0 };
  });

/**
 * Changes what a role grants, for everyone who has it at once. A ready-made role keeps its name;
 * Admin always holds everything.
 */
const update = writes(PERMISSIONS.team)
  .route({
    summary:
      "Changes a content role's actions, and the name of one an admin added; Admin can't change",
  })
  .input(z.object({ id: Id, ...RoleFields, name: RoleFields.name.optional() }))
  .output(Role)
  .handler(async ({ input, context: { tx, member } }) => {
    const role = await roleById(tx, input.id);

    if (role.key === ADMIN) {
      throw new ORPCError('BAD_REQUEST', { message: 'Admin always holds every permission' });
    }

    const [saved] = await tx
      .update(roles)
      .set({
        permissions: [...new Set(input.permissions)],
        ...(role.key === null && input.name !== undefined && { name: input.name }),
        ...(role.key === null &&
          input.description !== undefined && { description: input.description }),
      })
      .where(eq(roles.id, role.id))
      .returning();

    if (!saved) throw new Error('The role was not saved');

    await recordChanges(
      tx,
      member,
      objectOf(saved),
      { before: role, after: saved },
      trackFields(['name', 'description', 'permissions']),
    );

    const [held] = await tx
      .select({ total: count() })
      .from(teamMembers)
      .where(eq(teamMembers.roleId, role.id));

    return { ...saved, members: held?.total ?? 0 };
  });

/** Removes a role an admin added, once no member has it; the ready-made ones stay. */
const remove = writes(PERMISSIONS.team)
  .route({ summary: 'Removes a content role an admin added, once no member has it' })
  .input(z.object({ id: Id }))
  .output(z.object({ id: z.string() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const role = await roleById(tx, input.id);

    if (role.key !== null) {
      throw new ORPCError('BAD_REQUEST', { message: 'A ready-made role stays' });
    }

    const [held] = await tx
      .select({ total: count() })
      .from(teamMembers)
      .where(eq(teamMembers.roleId, role.id));

    if (held?.total) {
      throw new ORPCError('BAD_REQUEST', { message: 'Give its members another role first' });
    }

    await tx.delete(roles).where(eq(roles.id, role.id));
    await recordActivity(tx, member, [{ ...objectOf(role), action: 'deleted' }]);

    return { id: role.id };
  });

export const roleProcedures = { list, create, update, remove };

/** The content roles and languages assigned to members. */
const members = reads(PERMISSIONS.team)
  .route({ summary: "Lists core's team members who have a content role, with their languages" })
  .input(z.object({}))
  .output(z.array(Member))
  .handler(async ({ context: { tx, member } }) => {
    await rolesOf(tx, member.orgId);

    return tx
      .select({
        userId: teamMembers.userId,
        roleId: teamMembers.roleId,
        languages: teamMembers.languages,
      })
      .from(teamMembers);
  });

/**
 * Gives a member a role and their languages, or takes their role away (`roleId` null). A member
 * keeps the right to manage the team themselves: only someone else takes it away.
 */
const setMember = writes(PERMISSIONS.team)
  .route({
    summary:
      'Gives a team member a content role and the languages they write in, or takes their role away',
  })
  .input(
    z.object({
      userId: z.string().trim().min(1).max(100),
      roleId: Id.nullable(),
      languages: z.array(Language).max(50).default([]),
    }),
  )
  .output(Member.nullable())
  .handler(async ({ input, context: { tx, member } }) => {
    const role = input.roleId ? await roleById(tx, input.roleId) : null;

    if (
      input.userId === member.userId &&
      !isOwner(member) &&
      !(role && actionsOf({ ...role, languages: [] }).includes(PERMISSIONS.team))
    ) {
      throw new ORPCError('BAD_REQUEST', {
        message: 'You would lose the right to manage members and roles',
      });
    }

    const languages = [...new Set(input.languages)];

    const [current] = await tx
      .select({ role: roles.name, languages: teamMembers.languages })
      .from(teamMembers)
      .innerJoin(roles, eq(roles.id, teamMembers.roleId))
      .where(eq(teamMembers.userId, input.userId));

    // The role by its name, which the log keeps as it was.
    await recordChanges(
      tx,
      member,
      memberObject(null, input.userId),
      {
        before: { role: current?.role, languages: current?.languages ?? [] },
        after: { role: role?.name, languages: role ? languages : [] },
      },
      trackFields(['role', 'languages']),
    );

    if (!role) {
      await tx.delete(teamMembers).where(eq(teamMembers.userId, input.userId));

      return null;
    }

    const [saved] = await tx
      .insert(teamMembers)
      .values({ orgId: member.orgId, userId: input.userId, roleId: role.id, languages })
      .onConflictDoUpdate({
        target: [teamMembers.orgId, teamMembers.userId],
        set: { roleId: role.id, languages, updatedAt: new Date() },
      })
      .returning({
        userId: teamMembers.userId,
        roleId: teamMembers.roleId,
        languages: teamMembers.languages,
      });

    return saved ?? null;
  });

export const teamProcedures = { list: members, set: setMember };
