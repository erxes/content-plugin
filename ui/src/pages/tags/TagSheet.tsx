import { IconLink, IconLetterCase, IconPalette } from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import { Input } from 'erxes-ui';
import { FormRow, FormSheet } from '../../components/FormSheet.tsx';
import type { Outputs } from '../../lib/types.ts';
import { useCrud } from '../../lib/useCrud.ts';
import { orpc } from '../../orpc.ts';

export type Tag = Outputs['tags']['list']['tags'][number];

const textOf = (value: FormDataEntryValue | null) => (typeof value === 'string' ? value : '');

/** Adds a tag (`tag` undefined), or changes one, in the side panel. */
export const TagSheet = ({
  websiteId,
  open,
  tag,
  onClose,
}: {
  websiteId: string;
  open: boolean;
  tag?: Tag;
  onClose: () => void;
}) => {
  const crud = useCrud(orpc.tags.key());
  const done = {
    onError: crud.onError,
    onSuccess: async () => {
      await crud.onSuccess();
      onClose();
    },
  };
  const create = useMutation(orpc.tags.create.mutationOptions(done));
  const update = useMutation(orpc.tags.update.mutationOptions(done));
  const save = (form: FormData) => {
    const slug = textOf(form.get('slug')).trim();
    const fields = {
      name: textOf(form.get('name')),
      colorCode: textOf(form.get('colorCode')),
      ...(slug ? { slug } : {}),
    };

    if (tag) update.mutate({ id: tag.id, ...fields });
    else create.mutate({ websiteId, ...fields });
  };

  return (
    <FormSheet
      key={tag?.id ?? 'new'}
      open={open}
      title={tag ? 'Edit tag' : 'New tag'}
      busy={create.isPending || update.isPending}
      onSubmit={save}
      onClose={onClose}
    >
      <FormRow id="tag-name" label="Name" icon={IconLetterCase} required>
        <Input id="tag-name" name="name" required defaultValue={tag?.name} />
      </FormRow>
      <FormRow id="tag-slug" label="Slug" icon={IconLink} hint="Left empty, it follows the name.">
        <Input id="tag-slug" name="slug" defaultValue={tag?.slug} />
      </FormRow>
      <FormRow id="tag-color" label="Colour" icon={IconPalette}>
        <Input
          id="tag-color"
          name="colorCode"
          type="color"
          className="w-20"
          defaultValue={tag?.colorCode || '#888888'}
        />
      </FormRow>
    </FormSheet>
  );
};
