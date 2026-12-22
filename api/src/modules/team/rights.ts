import type { PluginMember } from '@erxes/plugin-sdk';
import { eq } from 'drizzle-orm';
import { core, LANGUAGES, languagePermission, PERMISSIONS } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { roles, teamMembers } from '#/db/schema/team.ts';
import { logger } from '#/logger.ts';
import { isOwner } from '../access.ts';
import { ADMIN, grantsOf, rolesOf } from './roles.ts';

const PAGE = 100;
const LANGUAGE_ACTIONS = Object.keys(LANGUAGES).map(languagePermission);

/** Active members whose core role allows `permission`, every page; owners always do. */
export const membersWho = async (
  orgId: string,
  permission: string,
  cursor?: string,
  found: { id: string; role: string }[] = [],
): Promise<{ id: string; role: string }[]> => {
  const page = await core
    .forOrg(orgId)
    .users.list({ permission, isActive: true, limit: PAGE, cursor });

  const all = [...found, ...page.data.map((user) => ({ id: user.id, role: user.role }))];
  const next = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;

  return next && all.length < 500 ? membersWho(orgId, permission, next, all) : all;
};

/** A member as core's roles had them: the ready-made role closest to their rights, and their languages. */
interface Imported {
  userId: string;
  key: string;
  languages: string[];
}

/** Which ready-made role a member's core rights come closest to; null for none. */
const keyOf = (role: string, holds: (action: string) => boolean) => {
  if (role === 'admin') return ADMIN;

  if (holds(PERMISSIONS.approve) && holds(PERMISSIONS.allAuthors)) return 'editor';

  if (holds(PERMISSIONS.publish)) return 'writer_direct';

  if (holds(PERMISSIONS.submit)) return 'writer_review';

  if (holds(PERMISSIONS.banners)) return 'ad_manager';

  return null;
};

/**
 * Each member's content rights as core's roles gave them, read once, when an organisation's
 * content team is first made. Owners need no role.
 */
const fromCore = async (orgId: string): Promise<Imported[]> => {
  const actions = [
    PERMISSIONS.approve,
    PERMISSIONS.allAuthors,
    PERMISSIONS.publish,
    PERMISSIONS.submit,
    PERMISSIONS.banners,
    PERMISSIONS.allLanguages,
    ...LANGUAGE_ACTIONS,
  ];

  const lists = await Promise.all(actions.map((action) => membersWho(orgId, action)));
  const holders = new Map(actions.map((action, index) => [action, lists[index] ?? []]));
  const people = new Map(lists.flat().map((user) => [user.id, user.role]));

  return [...people].flatMap(([userId, role]) => {
    if (role === 'owner') return [];

    const holds = (action: string) =>
      holders.get(action)?.some((user) => user.id === userId) ?? false;

    const key = keyOf(role, holds);

    if (!key) return [];

    const languages = holds(PERMISSIONS.allLanguages)
      ? []
      : Object.keys(LANGUAGES).filter((code) => holds(languagePermission(code)));

    return [{ userId, key, languages }];
  });
};

/** Organisations whose content team this process knows is made. */
const made = new Set<string>();

/**
 * Makes the organisation's content team the first time: the ready-made roles, and each member in
 * the one closest to their rights in core. False when core couldn't be read: nothing is made, and
 * the next request tries again.
 */
const makeTeam = async (orgId: string) => {
  if (made.has(orgId)) return true;

  const [existing] = await withOrg(orgId, (tx) => tx.select({ id: roles.id }).from(roles).limit(1));

  if (!existing) {
    const imported = await fromCore(orgId).catch((error: unknown) => {
      logger.warn({ err: error, orgId }, 'could not read core roles for the content team');

      return null;
    });

    if (!imported) return false;

    await withOrg(orgId, async (tx) => {
      const ids = new Map((await rolesOf(tx, orgId)).map((role) => [role.key, role.id]));

      const rows = imported.flatMap((member) => {
        const roleId = ids.get(member.key);

        return roleId
          ? [{ orgId, userId: member.userId, roleId, languages: member.languages }]
          : [];
      });

      if (rows.length) await tx.insert(teamMembers).values(rows).onConflictDoNothing();
    });

    logger.info({ orgId, members: imported.length }, 'content team made from core roles');
  }

  made.add(orgId);

  return true;
};

/** The member's role and languages in content, or undefined without a row. */
const placeOf = (orgId: string, userId: string) =>
  withOrg(orgId, async (tx) => {
    const [row] = await tx
      .select({ key: roles.key, permissions: roles.permissions, languages: teamMembers.languages })
      .from(teamMembers)
      .innerJoin(roles, eq(roles.id, teamMembers.roleId))
      .where(eq(teamMembers.userId, userId));

    return row;
  });

/** What a place in content grants: its role's actions, and its languages, or every one. */
export const actionsOf = (place: {
  key: string | null;
  permissions: string[];
  languages: string[];
}) => [
  ...grantsOf(place),
  ...(place.languages.length
    ? place.languages.map(languagePermission)
    : [PERMISSIONS.allLanguages]),
];

/** Admins added after the initial import can still view content in their permitted languages. */
const withoutRole = (member: PluginMember) => {
  if (member.role !== 'admin' || !member.can(PERMISSIONS.view)) return [];

  const languages = member.can(PERMISSIONS.allLanguages)
    ? [PERMISSIONS.allLanguages]
    : LANGUAGE_ACTIONS.filter((action) => member.can(action));

  return [PERMISSIONS.view, ...languages];
};

/**
 * An assigned content role takes precedence. Owners keep all rights, and their first request
 * also imports the team. While the import is unavailable, core's rights stand in.
 */
export const withContentRights = async (member: PluginMember): Promise<PluginMember> => {
  if (!(await makeTeam(member.orgId)) || isOwner(member)) return member;

  const place = await placeOf(member.orgId, member.userId);
  const granted = new Set(place ? actionsOf(place) : withoutRole(member));

  return { ...member, permissions: [...granted], can: (action) => granted.has(action) };
};

/** Forgets which organisations' teams are made: tests start from an empty database. */
export const forgetMadeTeams = () => made.clear();
