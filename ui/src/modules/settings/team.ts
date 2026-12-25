import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useT } from '~/i18n/i18n.ts';
import { useErrorToast } from '~/lib/errors.ts';
import type { Inputs } from '~/lib/types.ts';
import { orpc } from '~/orpc.ts';

/** What each action a role grants lets a member do, as English source text, row by row. */
const ACTION_TEXT: Record<string, { label: string; description?: string }> = {
  'content.post.view': { label: 'See websites and posts' },
  'content.post.submit': { label: 'Send posts to an editor' },
  'content.post.publish': { label: 'Publish their own posts directly' },
  'content.post.edit': { label: 'Edit posts' },
  'content.post.approve': { label: 'Accept, return, publish and schedule posts' },
  'content.post.all_authors': {
    label: "See and work on everyone's posts",
    description: 'Off: they see and change only the posts they wrote.',
  },
  'content.post.custom_fields': {
    label: 'See and fill in custom fields',
    description:
      'On posts, pages and categories. Off: they do not see them, and saving keeps them.',
  },
  'content.post.delete': { label: 'Delete posts' },
  'content.website.manage': { label: 'Website settings, pages, menus, categories and tags' },
  'content.banner.manage': { label: 'Banners and their report' },
  'content.team.manage': { label: 'Members and roles' },
  'content.reports.view': {
    label: 'View all reports',
    description: "The website's reports and every writer's. Off: only their own report.",
  },
};

/** The Roles table's groups of rows, in order, as English source text. */
const ACTION_GROUPS: { name: string; actions: string[] }[] = [
  {
    name: 'Writing',
    actions: [
      'content.post.view',
      'content.post.all_authors',
      'content.post.submit',
      'content.post.publish',
      'content.post.edit',
      'content.post.custom_fields',
    ],
  },
  { name: 'Editing and approval', actions: ['content.post.approve'] },
  { name: 'Deleting', actions: ['content.post.delete'] },
  { name: 'Website', actions: ['content.website.manage', 'content.banner.manage'] },
  { name: 'Reports', actions: ['content.reports.view'] },
  { name: 'Team', actions: ['content.team.manage'] },
];

/** The groups of the actions the API offers, each action with its text; an unknown one by name. */
export const actionGroups = (actions: string[]) => {
  const grouped = new Set(ACTION_GROUPS.flatMap((group) => group.actions));
  const others = actions.filter((action) => !grouped.has(action));

  return [
    ...ACTION_GROUPS.map((group) => ({
      name: group.name,
      actions: group.actions.filter((action) => actions.includes(action)),
    })),
    { name: 'Other', actions: others },
  ]
    .filter((group) => group.actions.length > 0)
    .map((group) => ({
      name: group.name,
      actions: group.actions.map((action) => ({
        action,
        ...(ACTION_TEXT[action] ?? { label: action }),
      })),
    }));
};

type RoleAction = Inputs['roles']['update']['permissions'][number];

const ROLE_ACTIONS = new Set<string>(Object.keys(ACTION_TEXT));

/** The actions of a list a role can be given, as the API takes them. */
export const grantable = (actions: string[]) =>
  actions.filter((action): action is RoleAction => ROLE_ACTIONS.has(action));

/** The role that always holds everything. */
export const ADMIN = 'admin';

/** Content's roles, left to right, and the actions they may grant. */
export const useRoles = () => {
  const query = useQuery(orpc.roles.list.queryOptions({ input: {} }));

  return {
    loading: query.isPending,
    roles: query.data?.roles ?? [],
    actions: query.data?.actions ?? [],
  };
};

export type Role = ReturnType<typeof useRoles>['roles'][number];

/** A role's name as members read it: a ready-made role's in their language, another's as typed. */
export const useRoleName = () => {
  const t = useT();

  return (role: Pick<Role, 'key' | 'name'>) => (role.key ? t(role.name) : role.name);
};

/** Each change to roles or members refreshes both: the Roles table counts members. */
const useTeamChange = () => {
  const queryClient = useQueryClient();

  return {
    onError: useErrorToast(),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: orpc.roles.key() }),
        queryClient.invalidateQueries({ queryKey: orpc.team.key() }),
        queryClient.invalidateQueries({ queryKey: orpc.me.key() }),
      ]),
  };
};

export const useRoleActions = () => {
  const options = useTeamChange();

  return {
    create: useMutation(orpc.roles.create.mutationOptions(options)),
    update: useMutation(orpc.roles.update.mutationOptions(options)),
    remove: useMutation(orpc.roles.remove.mutationOptions(options)),
  };
};

/** Each member's role and languages, by member id. */
export const useTeam = () => {
  const query = useQuery(orpc.team.list.queryOptions({ input: {} }));

  return {
    loading: query.isPending,
    places: new Map((query.data ?? []).map((place) => [place.userId, place])),
  };
};

export const useSetMember = () => useMutation(orpc.team.set.mutationOptions(useTeamChange()));
