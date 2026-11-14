import { useMutation } from '@tanstack/react-query';
import { Input, Textarea } from 'erxes-ui';
import { useState } from 'react';
import { ChoiceSelect } from '../../components/ChoiceSelect.tsx';
import { Field } from '../../components/Field.tsx';
import { FormDialog } from '../../components/FormDialog.tsx';
import { descendantsOf, flattenTree } from '../../lib/tree.ts';
import type { Outputs } from '../../lib/types.ts';
import { useCrud } from '../../lib/useCrud.ts';
import { orpc } from '../../orpc.ts';

export type Category = Outputs['categories']['list']['categories'][number];

const NONE = 'none';

/** Parents a category can take: any other, except those under it. */
const parentChoices = (categories: Category[], self?: Category) => {
  const excluded = self ? descendantsOf(categories, self.id) : new Set<string>();

  return [
    { value: NONE, label: 'No parent' },
    ...flattenTree(categories)
      .filter((row) => !excluded.has(row.id))
      .map((row) => ({ value: row.id, label: `${'— '.repeat(row.depth)}${row.name}` })),
  ];
};

/** Adds a category, or changes one. */
export const CategoryDialog = ({
  websiteId,
  category,
  categories,
  onClose,
}: {
  websiteId: string;
  category?: Category;
  categories: Category[];
  onClose: () => void;
}) => {
  const crud = useCrud(orpc.categories.key());
  const [draft, setDraft] = useState({
    name: category?.name ?? '',
    slug: category?.slug ?? '',
    description: category?.description ?? '',
    parentId: category?.parentId ?? NONE,
  });
  const done = {
    onError: crud.onError,
    onSuccess: async () => {
      await crud.onSuccess();
      onClose();
    },
  };
  const create = useMutation(orpc.categories.create.mutationOptions(done));
  const update = useMutation(orpc.categories.update.mutationOptions(done));
  const fields = {
    name: draft.name,
    description: draft.description,
    parentId: draft.parentId === NONE ? null : draft.parentId,
    ...(draft.slug.trim() ? { slug: draft.slug } : {}),
  };

  return (
    <FormDialog
      title={category ? 'Edit category' : 'New category'}
      busy={create.isPending || update.isPending}
      onSubmit={() =>
        category
          ? update.mutate({ id: category.id, ...fields })
          : create.mutate({ websiteId, ...fields })
      }
      onClose={onClose}
    >
      <Field id="category-name" label="Name">
        <Input
          id="category-name"
          required
          value={draft.name}
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
        />
      </Field>
      <Field id="category-slug" label="Slug" description="Left empty, it follows the name.">
        <Input
          id="category-slug"
          value={draft.slug}
          onChange={(event) => setDraft({ ...draft, slug: event.target.value })}
        />
      </Field>
      <Field label="Parent">
        <ChoiceSelect
          label="Parent"
          value={draft.parentId}
          choices={parentChoices(categories, category)}
          onChange={(parentId) => setDraft({ ...draft, parentId })}
        />
      </Field>
      <Field id="category-description" label="Description">
        <Textarea
          id="category-description"
          rows={3}
          value={draft.description}
          onChange={(event) => setDraft({ ...draft, description: event.target.value })}
        />
      </Field>
    </FormDialog>
  );
};
