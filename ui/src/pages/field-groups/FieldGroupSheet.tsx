import { IconCode, IconForms, IconLetterCase, IconListCheck } from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import { Input } from 'erxes-ui';
import { useState } from 'react';
import { CheckList } from '../../components/CheckList.tsx';
import { FormRow, SheetForm, SideSheet } from '../../components/FormSheet.tsx';
import { type FieldGroup, groupDraftOf, groupFieldsOf } from '../../lib/fieldGroups.ts';
import { useT } from '../../lib/i18n.ts';
import { useTerms } from '../../lib/terms.ts';
import { useCrud } from '../../lib/useCrud.ts';
import { orpc } from '../../orpc.ts';
import { FieldsEditor } from './FieldsEditor.tsx';

interface GroupFormProps {
  websiteId: string;
  group?: FieldGroup;
  onClose: () => void;
}

const GroupForm = ({ websiteId, group, onClose }: GroupFormProps) => {
  const t = useT();
  const { types } = useTerms(websiteId);
  const crud = useCrud(orpc.fieldGroups.key());
  const [draft, setDraft] = useState(() => groupDraftOf(group));
  const done = {
    onError: crud.onError,
    onSuccess: async () => {
      await crud.onSuccess();
      onClose();
    },
  };
  const create = useMutation(orpc.fieldGroups.create.mutationOptions(done));
  const update = useMutation(orpc.fieldGroups.update.mutationOptions(done));
  const places = [
    { id: 'post', name: t('Posts') },
    { id: 'page', name: t('Pages') },
    { id: 'category', name: t('Categories') },
    ...types.map((type) => ({ id: type.id, name: type.pluralLabel })),
  ];

  return (
    <SheetForm
      busy={create.isPending || update.isPending}
      onSubmit={() =>
        group
          ? update.mutate({ id: group.id, ...groupFieldsOf(draft) })
          : create.mutate({ websiteId, ...groupFieldsOf(draft) })
      }
      onCancel={onClose}
    >
      <FormRow id="group-label" label="Name" icon={IconLetterCase} required>
        <Input
          id="group-label"
          required
          value={draft.label}
          onChange={(event) => setDraft({ ...draft, label: event.target.value })}
        />
      </FormRow>
      <FormRow id="group-code" label="Code" icon={IconCode} hint="Left empty, it follows the name.">
        <Input
          id="group-code"
          className="font-mono"
          value={draft.code}
          onChange={(event) => setDraft({ ...draft, code: event.target.value })}
        />
      </FormRow>
      <FormRow label="Shows on" icon={IconListCheck} stacked>
        <CheckList
          id="group-places"
          items={places}
          value={draft.postTypeIds}
          onChange={(postTypeIds) => setDraft({ ...draft, postTypeIds })}
        />
      </FormRow>
      <FormRow label="Fields" icon={IconForms} stacked>
        <FieldsEditor fields={draft.fields} onChange={(fields) => setDraft({ ...draft, fields })} />
      </FormRow>
    </SheetForm>
  );
};

/** Adds a group of custom fields (`group` undefined), or changes one, and where it shows. */
export const FieldGroupSheet = ({ open, ...form }: GroupFormProps & { open: boolean }) => (
  <SideSheet
    open={open}
    size="lg"
    title={form.group ? 'Edit custom fields' : 'New custom fields'}
    onClose={form.onClose}
  >
    <GroupForm key={form.group?.id ?? 'new'} {...form} />
  </SideSheet>
);
