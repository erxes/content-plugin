import {
  IconAlignLeft,
  IconCode,
  IconLetterCase,
  IconStack2,
  IconToggleLeft,
} from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import { Input, Switch, Textarea } from 'erxes-ui';
import { FormRow, FormSheet } from '../../components/FormSheet.tsx';
import { textOf } from '../../lib/format.ts';
import type { Outputs } from '../../lib/types.ts';
import { useCrud } from '../../lib/useCrud.ts';
import { orpc } from '../../orpc.ts';

export type PostType = Outputs['postTypes']['list'][number];

/** Code, names, description and whether the type is in use. */
const PostTypeFields = ({ type }: { type: PostType | undefined }) => (
  <>
    <FormRow
      id="type-code"
      label="Code"
      icon={IconCode}
      required
      hint="Letters, digits and _ only, such as event."
    >
      <Input id="type-code" name="code" required defaultValue={type?.code} />
    </FormRow>
    <FormRow
      id="type-label"
      label="Name"
      icon={IconLetterCase}
      required
      hint="One of them, such as Event."
    >
      <Input id="type-label" name="label" required defaultValue={type?.label} />
    </FormRow>
    <FormRow id="type-plural" label="Plural name" icon={IconStack2} required hint="Such as Events.">
      <Input id="type-plural" name="pluralLabel" required defaultValue={type?.pluralLabel} />
    </FormRow>
    <FormRow id="type-description" label="Description" icon={IconAlignLeft} stacked>
      <Textarea
        id="type-description"
        name="description"
        rows={2}
        defaultValue={type?.description}
      />
    </FormRow>
    <FormRow id="type-active" label="Active" icon={IconToggleLeft}>
      <Switch
        id="type-active"
        name="isActive"
        className="justify-self-start"
        defaultChecked={type?.isActive ?? true}
      />
    </FormRow>
  </>
);

/** Adds a post type (`type` undefined), or changes one, in the side panel. Websites ask for posts by its code. */
export const PostTypeSheet = ({
  websiteId,
  open,
  type,
  onClose,
}: {
  websiteId: string;
  open: boolean;
  type?: PostType;
  onClose: () => void;
}) => {
  const crud = useCrud(orpc.postTypes.key());
  const done = {
    onError: crud.onError,
    onSuccess: async () => {
      await crud.onSuccess();
      onClose();
    },
  };
  const create = useMutation(orpc.postTypes.create.mutationOptions(done));
  const update = useMutation(orpc.postTypes.update.mutationOptions(done));
  const save = (form: FormData) => {
    const fields = {
      code: textOf(form.get('code')),
      label: textOf(form.get('label')),
      pluralLabel: textOf(form.get('pluralLabel')),
      description: textOf(form.get('description')),
      isActive: form.has('isActive'),
    };

    if (type) update.mutate({ id: type.id, ...fields });
    else create.mutate({ websiteId, ...fields });
  };

  return (
    <FormSheet
      key={type?.id ?? 'new'}
      open={open}
      title={type ? 'Edit post type' : 'New post type'}
      busy={create.isPending || update.isPending}
      onSubmit={save}
      onClose={onClose}
    >
      <PostTypeFields type={type} />
    </FormSheet>
  );
};
