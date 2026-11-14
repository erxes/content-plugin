import { useMutation } from '@tanstack/react-query';
import { Input } from 'erxes-ui';
import { useState } from 'react';
import { Field } from '../../components/Field.tsx';
import { FormDialog } from '../../components/FormDialog.tsx';
import type { Outputs } from '../../lib/types.ts';
import { useCrud } from '../../lib/useCrud.ts';
import { orpc } from '../../orpc.ts';

export type Tag = Outputs['tags']['list']['tags'][number];

/** Adds a tag, or changes one. */
export const TagDialog = ({
  websiteId,
  tag,
  onClose,
}: {
  websiteId: string;
  tag?: Tag;
  onClose: () => void;
}) => {
  const crud = useCrud(orpc.tags.key());
  const [name, setName] = useState(tag?.name ?? '');
  const [slug, setSlug] = useState(tag?.slug ?? '');
  const [colorCode, setColorCode] = useState(tag?.colorCode ?? '');
  const done = {
    onError: crud.onError,
    onSuccess: async () => {
      await crud.onSuccess();
      onClose();
    },
  };
  const create = useMutation(orpc.tags.create.mutationOptions(done));
  const update = useMutation(orpc.tags.update.mutationOptions(done));
  const fields = { name, colorCode, ...(slug.trim() ? { slug } : {}) };

  return (
    <FormDialog
      title={tag ? 'Edit tag' : 'New tag'}
      busy={create.isPending || update.isPending}
      onSubmit={() =>
        tag ? update.mutate({ id: tag.id, ...fields }) : create.mutate({ websiteId, ...fields })
      }
      onClose={onClose}
    >
      <Field id="tag-name" label="Name">
        <Input
          id="tag-name"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <Field id="tag-slug" label="Slug" description="Left empty, it follows the name.">
        <Input id="tag-slug" value={slug} onChange={(event) => setSlug(event.target.value)} />
      </Field>
      <Field id="tag-color" label="Colour">
        <Input
          id="tag-color"
          type="color"
          className="h-9 w-20 p-1"
          value={colorCode || '#888888'}
          onChange={(event) => setColorCode(event.target.value)}
        />
      </Field>
    </FormDialog>
  );
};
