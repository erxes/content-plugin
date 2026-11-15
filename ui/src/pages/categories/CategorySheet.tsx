import { IconAlignLeft, IconHierarchy, IconLetterCase, IconLink } from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import { Input, Textarea } from 'erxes-ui';
import { useState } from 'react';
import { ChoiceSelect } from '../../components/ChoiceSelect.tsx';
import { FormRow, FormSheet } from '../../components/FormSheet.tsx';
import { textOf } from '../../lib/format.ts';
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

/** The parent pick, sent with the form as `parentId`. */
const ParentField = ({ categories, self }: { categories: Category[]; self?: Category }) => {
  const [parentId, setParentId] = useState(self?.parentId ?? NONE);

  return (
    <FormRow label="Parent" icon={IconHierarchy}>
      <input type="hidden" name="parentId" value={parentId} />
      <ChoiceSelect
        label="Parent"
        value={parentId}
        choices={parentChoices(categories, self)}
        onChange={setParentId}
      />
    </FormRow>
  );
};

/** Adds a category (`category` undefined), or changes one, in the side panel. */
export const CategorySheet = ({
  websiteId,
  open,
  category,
  categories,
  onClose,
}: {
  websiteId: string;
  open: boolean;
  category?: Category;
  categories: Category[];
  onClose: () => void;
}) => {
  const crud = useCrud(orpc.categories.key());
  const done = {
    onError: crud.onError,
    onSuccess: async () => {
      await crud.onSuccess();
      onClose();
    },
  };
  const create = useMutation(orpc.categories.create.mutationOptions(done));
  const update = useMutation(orpc.categories.update.mutationOptions(done));
  const save = (form: FormData) => {
    const slug = textOf(form.get('slug')).trim();
    const parentId = textOf(form.get('parentId'));
    const fields = {
      name: textOf(form.get('name')),
      description: textOf(form.get('description')),
      parentId: parentId === NONE || !parentId ? null : parentId,
      ...(slug ? { slug } : {}),
    };

    if (category) update.mutate({ id: category.id, ...fields });
    else create.mutate({ websiteId, ...fields });
  };

  return (
    <FormSheet
      key={category?.id ?? 'new'}
      open={open}
      title={category ? 'Edit category' : 'New category'}
      busy={create.isPending || update.isPending}
      onSubmit={save}
      onClose={onClose}
    >
      <FormRow id="category-name" label="Name" icon={IconLetterCase} required>
        <Input id="category-name" name="name" required defaultValue={category?.name} />
      </FormRow>
      <FormRow
        id="category-slug"
        label="Slug"
        icon={IconLink}
        hint="Left empty, it follows the name."
      >
        <Input id="category-slug" name="slug" defaultValue={category?.slug} />
      </FormRow>
      <ParentField categories={categories} self={category} />
      <FormRow id="category-description" label="Description" icon={IconAlignLeft} stacked>
        <Textarea
          id="category-description"
          name="description"
          rows={3}
          defaultValue={category?.description}
        />
      </FormRow>
    </FormSheet>
  );
};
