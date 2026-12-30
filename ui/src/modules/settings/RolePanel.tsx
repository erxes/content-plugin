import { IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Input, Textarea, useToast, type TRecordDraftProps, type TRecordSlotProps } from 'erxes-ui';
import { FormRow } from '~/components/FormRow.tsx';
import { MoreMenu, type RowAction } from '~/components/list/RowMenu.tsx';
import { DetailForm, Loaded, PanelTitle, useResetKey } from '~/components/Panel.tsx';
import { RecordForm } from '~/components/RecordForm.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { textOf } from '~/lib/format.ts';
import { ROLE_TYPE } from '~/lib/records.ts';
import { savingOf, useCrud, useRemoveOptions } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';
import { grantable, type Role, useRoleActions, useRoleName } from './team.ts';

/** The role the panel shows, from the roles list its slots share. */
const useRole = (id: string) =>
  useQuery(
    orpc.roles.list.queryOptions({
      input: {},
      select: (data) => {
        const role = data.roles.find((each) => each.id === id);

        if (!role) throw new Error('This role no longer exists');

        return role;
      },
    }),
  );

/** Under the name: a ready-made role keeps it, and a new role starts with no actions. */
const nameHint = (role: Role | undefined) => {
  if (!role) return 'It starts with nothing: tick what it may do on the Roles page.';

  return role.key ? 'A ready-made role keeps its name.' : undefined;
};

/** Its name and what it is for. A ready-made role keeps both. */
const RoleFields = ({ role }: { role: Role | undefined }) => {
  const t = useT();
  const roleName = useRoleName();
  const readyMade = Boolean(role?.key);

  return (
    <>
      <FormRow id="role-name" label="Name" required hint={nameHint(role)}>
        <Input
          id="role-name"
          name="name"
          required
          disabled={readyMade}
          defaultValue={role ? roleName(role) : ''}
        />
      </FormRow>
      <FormRow id="role-description" label="Description">
        <Textarea
          id="role-description"
          name="description"
          rows={2}
          disabled={readyMade}
          defaultValue={role?.key ? t(role.description) : role?.description}
        />
      </FormRow>
    </>
  );
};

/** A role's save: what the roles list and the members page show refreshes, and a toast says so. */
const useSaved = (onSaved?: (id: string) => void) => {
  const t = useT();
  const { toast } = useToast();

  return {
    onSuccess: (saved: { id: string }) => {
      toast({ title: t('Saved') });
      onSaved?.(saved.id);
    },
  };
};

/** A new role in core's side panel. It starts with nothing; the Roles page says what it may do. */
export const RoleNew = ({ onCreated, onCancel }: TRecordDraftProps) => {
  const { create } = useRoleActions();
  const saved = useSaved(onCreated);

  const save = (form: FormData) =>
    create.mutate(
      {
        name: textOf(form.get('name')),
        description: textOf(form.get('description')),
        permissions: [],
      },
      saved,
    );

  return (
    <RecordForm busy={savingOf(create)} saveLabel="Create role" onSubmit={save} onCancel={onCancel}>
      <RoleFields role={undefined} />
    </RecordForm>
  );
};

const RoleDetailForm = ({ role }: { role: Role }) => {
  const { can } = useAccess();
  const { update } = useRoleActions();
  const saved = useSaved();
  const reset = useResetKey(`${role.name}\u0000${role.description}`);

  const save = (form: FormData) =>
    update.mutate(
      {
        id: role.id,
        name: textOf(form.get('name')),
        description: textOf(form.get('description')),
        permissions: grantable(role.permissions),
      },
      saved,
    );

  return (
    <DetailForm>
      <RecordForm
        key={reset.key}
        busy={update.isPending}
        readOnly={role.key !== null || !can('team.manage')}
        onSubmit={save}
        onCancel={reset.reset}
      >
        <RoleFields role={role} />
      </RecordForm>
    </DetailForm>
  );
};

/** The Detail tab: a role's name and description, saved with Save. */
export const RoleDetail = ({ contentId }: TRecordSlotProps) => (
  <Loaded query={useRole(contentId)}>{(role) => <RoleDetailForm role={role} />}</Loaded>
);

export const RoleTitle = ({ contentId }: TRecordSlotProps) => {
  const roleName = useRoleName();

  return <PanelTitle query={useRole(contentId)} title={roleName} />;
};

/** How many members have it. */
export const RoleSubtitle = ({ contentId }: TRecordSlotProps) => {
  const t = useT();
  const role = useRole(contentId).data;

  return (
    role && (
      <span className="text-muted-foreground">
        {t('Members: {{total}}', { total: role.members })}
      </span>
    )
  );
};

/**
 * Delete, for a role an admin added; for its row menu and its panel. While members have it, it
 * says to give them another role first.
 */
export const useRoleMenu = () => {
  const t = useT();
  const { can } = useAccess();
  const { toast } = useToast();
  const crud = useCrud(orpc.roles.key());

  const remove = useMutation(
    orpc.roles.remove.mutationOptions(useRemoveOptions(orpc.roles.key(), ROLE_TYPE)),
  );

  const removeRole = (role: Role) =>
    role.members > 0
      ? toast({ title: t('Give its members another role first'), variant: 'destructive' })
      : void crud.confirmDelete(role.name).then(() => remove.mutate({ id: role.id }));

  return (role: Role): RowAction[] =>
    can('team.manage') && role.key === null
      ? [{ label: 'Delete', icon: IconTrash, destructive: true, onClick: () => removeRole(role) }]
      : [];
};

export const RoleActions = ({ contentId }: TRecordSlotProps) => {
  const role = useRole(contentId).data;
  const menu = useRoleMenu();

  return role ? <MoreMenu ghost actions={menu(role)} /> : null;
};
