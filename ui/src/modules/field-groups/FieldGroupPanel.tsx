import { IconCode, IconLetterCase, IconListCheck } from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import { Input } from 'erxes-ui';
import { useState } from 'react';
import { FormRow, FormSection, SheetForm, SideSheet } from '~/components/FormSheet.tsx';
import { MultiPick } from '~/components/MultiPick.tsx';
import { type FieldGroup, groupDraftOf, groupFieldsOf } from '~/lib/fieldGroups.ts';
import { useT } from '~/i18n/i18n.ts';
import { useTerms } from '~/lib/terms.ts';
import { useCrud } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';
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
    { value: 'post', label: t('Posts') },
    { value: 'page', label: t('Pages') },
    { value: 'category', label: t('Categories') },
    ...types.map((type) => ({ value: type.id, label: type.pluralLabel })),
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
      <FormSection title={t('Group')}>
        <FormRow id="group-label" label="Name" icon={IconLetterCase} required>
          <Input
            id="group-label"
            required
            value={draft.label}
            onChange={(event) => setDraft({ ...draft, label: event.target.value })}
          />
        </FormRow>
        <FormRow
          id="group-code"
          label="Code"
          icon={IconCode}
          hint="Left empty, it follows the name."
        >
          <Input
            id="group-code"
            className="font-mono"
            value={draft.code}
            onChange={(event) => setDraft({ ...draft, code: event.target.value })}
          />
        </FormRow>
        <FormRow id="group-places" label="Shows on" icon={IconListCheck}>
          <MultiPick
            id="group-places"
            items={places}
            value={draft.postTypeIds}
            onChange={(postTypeIds) => setDraft({ ...draft, postTypeIds })}
            placeholder="Posts, pages or categories"
          />
        </FormRow>
      </FormSection>
      <FieldsEditor fields={draft.fields} onChange={(fields) => setDraft({ ...draft, fields })} />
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
