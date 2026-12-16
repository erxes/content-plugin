import { IconPlus, IconTrash } from '@tabler/icons-react';
import { Button, Checkbox, Input, Skeleton, Table } from 'erxes-ui';
import { Fragment, useState } from 'react';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import {
  actionGroups,
  ADMIN,
  grantable,
  type Role,
  useRoleActions,
  useRoleName,
  useRoles,
} from './team.ts';

/** A role's column head: its name, how many have it, and Remove for one an admin added. */
const RoleHead = ({ role }: { role: Role }) => {
  const t = useT();
  const roleName = useRoleName();
  const { remove } = useRoleActions();

  return (
    <Table.Head className="w-32 text-center align-top">
      <span className="block font-medium" title={role.key ? t(role.description) : role.description}>
        {roleName(role)}
      </span>
      <span className="block text-xs font-normal text-muted-foreground">
        {t('Members: {{total}}', { total: role.members })}
      </span>
      {role.key === null && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="mx-auto"
          aria-label={t('Remove {{name}}', { name: role.name })}
          title={role.members ? t('Give its members another role first') : t('Remove')}
          disabled={role.members > 0 || remove.isPending}
          onClick={() => remove.mutate({ id: role.id })}
        >
          <IconTrash />
        </Button>
      )}
    </Table.Head>
  );
};

/** The roles as columns and the actions as rows, grouped; each cell switches one at once. */
const RoleTable = ({ roles, actions }: { roles: Role[]; actions: string[] }) => {
  const t = useT();
  const roleName = useRoleName();
  const { update } = useRoleActions();

  const toggle = (role: Role, action: string, on: boolean) =>
    update.mutate({
      id: role.id,
      permissions: grantable(
        on ? [...role.permissions, action] : role.permissions.filter((held) => held !== action),
      ),
    });

  return (
    <div className="overflow-x-auto rounded-md border">
      {/* Fixed columns: the action's name, then a narrow one per role, scrolling past the card. */}
      <Table className="w-auto min-w-full">
        <Table.Header>
          <Table.Row>
            <Table.Head className="w-80 min-w-44">{t('What they can do')}</Table.Head>
            {roles.map((role) => (
              <RoleHead key={role.id} role={role} />
            ))}
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {actionGroups(actions).map((group) => (
            <Fragment key={group.name}>
              <Table.Row>
                <Table.Cell colSpan={roles.length + 1}>
                  <span className="text-xs font-medium text-muted-foreground uppercase">
                    {t(group.name)}
                  </span>
                </Table.Cell>
              </Table.Row>
              {group.actions.map((item) => (
                <Table.Row key={item.action}>
                  <Table.Cell className="h-auto whitespace-normal">
                    <span className="block">{t(item.label)}</span>
                    {item.description && (
                      <span className="block text-xs text-muted-foreground">
                        {t(item.description)}
                      </span>
                    )}
                  </Table.Cell>
                  {roles.map((role) => (
                    <Table.Cell key={role.id} className="text-center">
                      <Checkbox
                        aria-label={`${roleName(role)}: ${t(item.label)}`}
                        checked={role.permissions.includes(item.action)}
                        disabled={role.key === ADMIN || update.isPending}
                        onCheckedChange={(on) => toggle(role, item.action, on)}
                      />
                    </Table.Cell>
                  ))}
                </Table.Row>
              ))}
            </Fragment>
          ))}
        </Table.Body>
      </Table>
    </div>
  );
};

/** A new role on the right: its name, starting as a copy of another role's actions. */
const NewRole = ({ roles }: { roles: Role[] }) => {
  const t = useT();
  const roleName = useRoleName();
  const { create } = useRoleActions();
  const [name, setName] = useState('');
  const [copyOf, setCopyOf] = useState(roles[0]?.id ?? '');

  const add = () =>
    create.mutate(
      {
        name: name.trim(),
        permissions: grantable(roles.find((role) => role.id === copyOf)?.permissions ?? []),
      },
      { onSuccess: () => setName('') },
    );

  return (
    <div className="flex flex-col gap-2 rounded-md border border-dashed p-3 sm:flex-row sm:items-center">
      <Input
        aria-label={t('New role name')}
        placeholder={t('New role name')}
        className="sm:w-56"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <div className="sm:w-60">
        <ChoiceSelect
          label="Copy of"
          value={copyOf}
          choices={roles.map((role) => ({ value: role.id, label: roleName(role) }))}
          onChange={setCopyOf}
        />
      </div>
      <Button type="button" disabled={!name.trim() || create.isPending} onClick={add}>
        <IconPlus />
        {t('Add role')}
      </Button>
    </div>
  );
};

/**
 * What each content role may do, on every website, changed for everyone in it at once. Admin
 * always holds everything; owners can do everything without a role.
 */
export const RolesSection = () => {
  const { loading, roles, actions } = useRoles();

  return (
    <FormCard
      title="Roles"
      description="What each role may do in content, on every website. A change applies at once to everyone with the role. Admin always holds everything, and owners can do everything."
    >
      {loading ? (
        <Skeleton className="h-64" />
      ) : (
        <>
          <RoleTable roles={roles} actions={actions} />
          <NewRole roles={roles} />
        </>
      )}
    </FormCard>
  );
};
