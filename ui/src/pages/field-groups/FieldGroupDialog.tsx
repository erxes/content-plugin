import { useMutation } from '@tanstack/react-query';
import { Input } from 'erxes-ui';
import { useState } from 'react';
import { CheckList } from '../../components/CheckList.tsx';
import { Field } from '../../components/Field.tsx';
import { FormDialog } from '../../components/FormDialog.tsx';
import { type FieldGroup, groupDraftOf, groupFieldsOf } from '../../lib/fieldGroups.ts';
import { useT } from '../../lib/i18n.ts';
import { useTerms } from '../../lib/terms.ts';
import { useCrud } from '../../lib/useCrud.ts';
import { orpc } from '../../orpc.ts';
import { FieldsEditor } from './FieldsEditor.tsx';

/** Adds a group of custom fields, or changes one, and where it shows. */
export const FieldGroupDialog = ({
  websiteId,
  group,
  onClose,
}: {
  websiteId: string;
  group?: FieldGroup;
  onClose: () => void;
}) => {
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
    <FormDialog
      wide
      title={group ? 'Edit custom fields' : 'New custom fields'}
      busy={create.isPending || update.isPending}
      onSubmit={() =>
        group
          ? update.mutate({ id: group.id, ...groupFieldsOf(draft) })
          : create.mutate({ websiteId, ...groupFieldsOf(draft) })
      }
      onClose={onClose}
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field id="group-label" label="Name">
          <Input
            id="group-label"
            required
            value={draft.label}
            onChange={(event) => setDraft({ ...draft, label: event.target.value })}
          />
        </Field>
        <Field id="group-code" label="Code" description="Left empty, it follows the name.">
          <Input
            id="group-code"
            className="font-mono"
            value={draft.code}
            onChange={(event) => setDraft({ ...draft, code: event.target.value })}
          />
        </Field>
      </div>
      <Field label="Shows on">
        <CheckList
          id="group-places"
          items={places}
          value={draft.postTypeIds}
          onChange={(postTypeIds) => setDraft({ ...draft, postTypeIds })}
        />
      </Field>
      <Field label="Fields">
        <FieldsEditor fields={draft.fields} onChange={(fields) => setDraft({ ...draft, fields })} />
      </Field>
    </FormDialog>
  );
};
