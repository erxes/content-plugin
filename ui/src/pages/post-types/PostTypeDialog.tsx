import { useMutation } from '@tanstack/react-query';
import { Input, Switch, Textarea } from 'erxes-ui';
import { useState } from 'react';
import { Field } from '../../components/Field.tsx';
import { FormDialog } from '../../components/FormDialog.tsx';
import { useT } from '../../lib/i18n.ts';
import type { Outputs } from '../../lib/types.ts';
import { useCrud } from '../../lib/useCrud.ts';
import { orpc } from '../../orpc.ts';

export type PostType = Outputs['postTypes']['list'][number];

/** Adds a post type, or changes one. Websites ask for posts by its code. */
export const PostTypeDialog = ({
  websiteId,
  type,
  onClose,
}: {
  websiteId: string;
  type?: PostType;
  onClose: () => void;
}) => {
  const t = useT();
  const crud = useCrud(orpc.postTypes.key());
  const [draft, setDraft] = useState({
    code: type?.code ?? '',
    label: type?.label ?? '',
    pluralLabel: type?.pluralLabel ?? '',
    description: type?.description ?? '',
    isActive: type?.isActive ?? true,
  });
  const done = {
    onError: crud.onError,
    onSuccess: async () => {
      await crud.onSuccess();
      onClose();
    },
  };
  const create = useMutation(orpc.postTypes.create.mutationOptions(done));
  const update = useMutation(orpc.postTypes.update.mutationOptions(done));
  const text = (key: 'code' | 'label' | 'pluralLabel', label: string, description?: string) => (
    <Field id={`type-${key}`} label={label} description={description}>
      <Input
        id={`type-${key}`}
        required
        value={draft[key]}
        onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
      />
    </Field>
  );

  return (
    <FormDialog
      title={type ? 'Edit post type' : 'New post type'}
      busy={create.isPending || update.isPending}
      onSubmit={() =>
        type ? update.mutate({ id: type.id, ...draft }) : create.mutate({ websiteId, ...draft })
      }
      onClose={onClose}
    >
      {text('code', 'Code', 'Letters, digits and _ only, such as event.')}
      {text('label', 'Name', 'One of them, such as Event.')}
      {text('pluralLabel', 'Plural name', 'Such as Events.')}
      <Field id="type-description" label="Description">
        <Textarea
          id="type-description"
          rows={2}
          value={draft.description}
          onChange={(event) => setDraft({ ...draft, description: event.target.value })}
        />
      </Field>
      <label className="flex items-center justify-between gap-3 text-sm font-medium">
        {t('Active')}
        <Switch
          checked={draft.isActive}
          onCheckedChange={(isActive) => setDraft({ ...draft, isActive })}
        />
      </label>
    </FormDialog>
  );
};
