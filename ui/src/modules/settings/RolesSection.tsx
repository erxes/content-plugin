import { IconPencil, IconPlus } from '@tabler/icons-react';
import { Button, Checkbox, Skeleton, Table, useOpenRecord } from 'erxes-ui';
import { Fragment } from 'react';
import { FormCard } from '~/components/FormPage.tsx';
import { MoreMenu } from '~/components/list/RowMenu.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { ROLE_TYPE } from '~/lib/records.ts';
import { useRoleMenu } from './RolePanel.tsx';
import {
  actionGroups,
  ADMIN,
  grantable,
  type Role,
  useRoleActions,
  useRoleName,
  useRoles,
} from './team.ts';

/** A role's column head: its name and how many have it. */
const RoleHead = ({ role }: { role: Role }) => {
  const t = useT();
  const roleName = useRoleName();

  return (
    <Table.Head className="w-32 text-center align-top">
      <span className="block font-medium" title={role.key ? t(role.description) : role.description}>
        {roleName(role)}
      </span>
      <span className="block text-xs font-normal text-muted-foreground">
        {t('Members: {{total}}', { total: role.members })}
      </span>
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

/** Opens a new role in core's side panel; the page's one primary action. */
export const NewRoleButton = () => {
  const t = useT();
  const { can } = useAccess();
  const { openNew } = useOpenRecord();

  return can('team.manage') ? (
    <Button onClick={() => openNew(ROLE_TYPE, {})}>
      <IconPlus />
      {t('New role')}
    </Button>
  ) : null;
};

/** Each role with what it is for and how many have it; a name opens it to rename or delete. */
const RoleList = ({ roles }: { roles: Role[] }) => {
  const t = useT();
  const roleName = useRoleName();
  const { open } = useOpenRecord();
  const menu = useRoleMenu();

  const openRole = (role: Role) => () => open({ contentType: ROLE_TYPE, contentId: role.id });

  return (
    <div className="rounded-md border">
      <Table>
        <Table.Header>
          <Table.Row>
            <Table.Head>{t('Role')}</Table.Head>
            <Table.Head className="w-28 text-right">{t('Members')}</Table.Head>
            <Table.Head className="w-12" />
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {roles.map((role) => (
            <Table.Row key={role.id}>
              <Table.Cell className="h-auto whitespace-normal">
                <button
                  type="button"
                  className="block text-left font-medium hover:underline"
                  onClick={openRole(role)}
                >
                  {roleName(role)}
                </button>
                <span className="block text-xs text-muted-foreground">
                  {role.key ? t(role.description) : role.description}
                </span>
              </Table.Cell>
              <Table.Cell className="text-right">{role.members}</Table.Cell>
              <Table.Cell>
                <MoreMenu
                  ghost
                  actions={[
                    { label: 'Open', icon: IconPencil, onClick: openRole(role) },
                    ...menu(role),
                  ]}
                />
              </Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table>
    </div>
  );
};

/**
 * The content roles: a list to open, rename and delete them, then what each may do on every
 * website, changed for everyone in it at once. Admin always holds everything; owners can do
 * everything without a role.
 */
export const RolesSection = () => {
  const { loading, roles, actions } = useRoles();

  return (
    <>
      <FormCard title="Roles" description="The roles members are given on the Members page.">
        {loading ? <Skeleton className="h-40" /> : <RoleList roles={roles} />}
      </FormCard>
      <FormCard
        title="What each role may do"
        description="On every website. A change applies at once to everyone with the role. Admin always holds everything, and owners can do everything."
      >
        {loading ? <Skeleton className="h-64" /> : <RoleTable roles={roles} actions={actions} />}
      </FormCard>
    </>
  );
};
