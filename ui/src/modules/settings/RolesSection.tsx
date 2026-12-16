import { memberQueries, orpc as core } from '@erxes/core-contract/client';
import { IconPlus } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Checkbox, Skeleton, Table } from 'erxes-ui';
import { Link } from 'react-router-dom';
import { FormCard } from '~/components/FormPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useErrorToast } from '~/lib/errors.ts';
import { PLUGIN } from '~/orpc.ts';

/** Core's built-in roles, whose seeded names the plugin translates. */
const BUILTIN_NAMES = new Set(['Owner', 'Admin', 'Member']);

/**
 * Core's roles with content's permissions and ready-made roles. Roles live in core, so a change
 * here is the same as one on core's Roles page, and core checks it the same way.
 */
const useContentRoles = () => {
  const queryClient = useQueryClient();
  const onError = useErrorToast();
  const me = useQuery(memberQueries.me);
  const roles = useQuery(core.roles.list.queryOptions());
  const permissions = useQuery(core.roles.permissions.queryOptions());
  const presets = useQuery(core.roles.permissionSets.queryOptions());

  const onSuccess = () => queryClient.invalidateQueries({ queryKey: core.roles.key() });
  const update = useMutation(core.roles.update.mutationOptions({ onSuccess, onError }));
  const create = useMutation(core.roles.create.mutationOptions({ onSuccess, onError }));

  return {
    loading: roles.isPending || permissions.isPending || presets.isPending,
    canManage: me.data?.permissions.includes('roles.manage') ?? false,
    roles: roles.data?.data ?? [],
    actions: (permissions.data?.data ?? []).filter((permission) => permission.source === PLUGIN),
    presets: (presets.data?.data ?? []).filter((preset) => preset.source === PLUGIN),
    update,
    create,
  };
};

type Role = ReturnType<typeof useContentRoles>['roles'][number];

/** A role's name as members read it: core's built-in roles in their language. */
const useRoleName = () => {
  const t = useT();

  return (role: { name: string }) => (BUILTIN_NAMES.has(role.name) ? t(role.name) : role.name);
};

/** Owner and Admin have everything; another role has what it lists, or everything with `*`. */
const holds = (role: Role, action: string) =>
  !role.editable || role.permissions.includes('*') || role.permissions.includes(action);

/** The roles as columns and content's permissions as rows, each cell a role's permission. */
const RoleTable = ({ access }: { access: ReturnType<typeof useContentRoles> }) => {
  const t = useT();
  const { roles, actions, canManage, update } = access;
  const roleName = useRoleName();

  const toggle = (role: Role, action: string, on: boolean) =>
    update.mutate({
      key: role.key,
      permissions: on
        ? [...role.permissions, action]
        : role.permissions.filter((held) => held !== action),
    });

  return (
    <div className="overflow-x-auto rounded-md border">
      {/* Fixed columns: the permission's name, then a narrow one per role, scrolling past the card. */}
      <Table className="w-auto min-w-full">
        <Table.Header>
          <Table.Row>
            <Table.Head className="w-80 min-w-44">{t('Permission')}</Table.Head>
            {roles.map((role) => (
              <Table.Head key={role.key} className="w-28 text-center">
                <span className="block font-medium">{roleName(role)}</span>
                <span className="block text-xs font-normal text-muted-foreground">
                  {t('Members: {{total}}', { total: role.members })}
                </span>
              </Table.Head>
            ))}
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {actions.map((permission) => (
            <Table.Row key={permission.action}>
              <Table.Cell className="h-auto whitespace-normal">
                <span className="block">{t(permission.label)}</span>
                {permission.description && (
                  <span className="block text-xs text-muted-foreground">
                    {t(permission.description)}
                  </span>
                )}
              </Table.Cell>
              {roles.map((role) => (
                <Table.Cell key={role.key} className="text-center">
                  <Checkbox
                    aria-label={`${roleName(role)}: ${t(permission.label)}`}
                    checked={holds(role, permission.action)}
                    disabled={!canManage || !role.editable || update.isPending}
                    onCheckedChange={(on) => toggle(role, permission.action, on)}
                  />
                </Table.Cell>
              ))}
            </Table.Row>
          ))}
        </Table.Body>
      </Table>
    </div>
  );
};

/** A button per ready-made role the organisation doesn't have yet, which adds it. */
const PresetButtons = ({ access }: { access: ReturnType<typeof useContentRoles> }) => {
  const t = useT();
  const { roles, presets, create } = access;
  const names = new Set(roles.map((role) => role.name));
  const missing = presets.filter((preset) => !names.has(t(preset.label)));

  if (!missing.length) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {missing.map((preset) => (
        <Button
          key={preset.key}
          type="button"
          variant="outline"
          size="sm"
          title={preset.description ? t(preset.description) : undefined}
          disabled={create.isPending}
          onClick={() =>
            create.mutate({
              name: t(preset.label),
              description: preset.description ? t(preset.description) : '',
              permissions: preset.permissions,
            })
          }
        >
          <IconPlus />
          {t('New role: {{name}}', { name: t(preset.label) })}
        </Button>
      ))}
    </div>
  );
};

/**
 * What each role may do in content, changed in place. Roles are the organisation's, so a change
 * applies to every website; giving a member a role stays on core's Team members page.
 */
export const RolesSection = () => {
  const t = useT();
  const access = useContentRoles();

  return (
    <FormCard
      title="Roles"
      description="What each role may do in content, on every website. Owner and Admin can do everything."
      actions={
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" render={<Link to="/settings/team-members" />}>
            {t('Give members a role')}
          </Button>
          <Button variant="ghost" size="sm" render={<Link to="/settings/roles" />}>
            {t('All permissions')}
          </Button>
        </div>
      }
    >
      {access.loading ? <Skeleton className="h-64" /> : <RoleTable access={access} />}
      {access.canManage ? (
        <PresetButtons access={access} />
      ) : (
        <p className="text-sm text-muted-foreground">
          {t('Only members who can manage roles change them.')}
        </p>
      )}
    </FormCard>
  );
};
