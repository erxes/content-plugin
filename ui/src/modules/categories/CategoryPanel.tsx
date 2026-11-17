import {
  IconAlignLeft,
  IconHierarchy,
  IconLetterCase,
  IconLink,
  IconToggleLeft,
  IconTrash,
} from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Input, Textarea, type TRecordDraftProps, type TRecordSlotProps } from 'erxes-ui';
import { useState } from 'react';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { FormRow } from '~/components/FormRow.tsx';
import { MoreMenu } from '~/components/list/RowMenu.tsx';
import {
  draftWebsiteId,
  Loaded,
  NoWebsite,
  PanelTitle,
  Section,
  useResetKey,
} from '~/components/Panel.tsx';
import { RecordForm } from '~/components/RecordForm.tsx';
import { Translations } from '~/components/Translations.tsx';
import { useAccess } from '~/lib/access.tsx';
import { textOf } from '~/lib/format.ts';
import { useTerms } from '~/lib/terms.ts';
import { descendantsOf, flattenTree } from '~/lib/tree.ts';
import type { Outputs } from '~/lib/types.ts';
import { CATEGORY_TYPE } from '~/lib/records.ts';
import { useCrud, useRemoveOptions } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';

export type Category = Outputs['categories']['get']['category'];

const NONE = 'none';

/** The category the panel shows; its slots share this one query. */
const useCategory = (id: string) => useQuery(orpc.categories.get.queryOptions({ input: { id } }));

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
const ParentField = ({ websiteId, self }: { websiteId: string; self?: Category }) => {
  const { categories } = useTerms(websiteId);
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

/** A new category (`category` undefined) or a change to one, in core's form rows. */
const CategoryForm = ({
  websiteId,
  category,
  onSaved,
  onCancel,
}: {
  websiteId: string;
  category?: Category;
  onSaved?: (id: string) => void;
  onCancel: () => void;
}) => {
  const { can } = useAccess();
  const crud = useCrud(orpc.categories.key());

  const done = {
    onError: crud.onError,
    onSuccess: async (saved: { id: string }) => {
      await crud.onSuccess();
      onSaved?.(saved.id);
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
    <RecordForm
      busy={create.isPending || update.isPending}
      readOnly={!can('website.manage')}
      saveLabel={category ? undefined : 'Create category'}
      onSubmit={save}
      onCancel={onCancel}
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
      <ParentField websiteId={websiteId} self={category} />
      <FormRow id="category-description" label="Description" icon={IconAlignLeft}>
        <Textarea
          id="category-description"
          name="description"
          rows={3}
          defaultValue={category?.description}
        />
      </FormRow>
    </RecordForm>
  );
};

/** A new category in core's side panel; Save puts the category in its place. */
export const CategoryNew = (props: TRecordDraftProps) => {
  const websiteId = draftWebsiteId(props);

  if (!websiteId) return <NoWebsite />;

  return <CategoryForm websiteId={websiteId} onSaved={props.onCreated} onCancel={props.onCancel} />;
};

export const CategoryTitle = ({ contentId }: TRecordSlotProps) => (
  <PanelTitle query={useCategory(contentId)} title={({ category }) => category.name} />
);

/** Activate or deactivate, and delete, for its row menu and its panel's header. */
export const useCategoryActions = () => {
  const { can } = useAccess();
  const crud = useCrud(orpc.categories.key());
  const toggle = useMutation(orpc.categories.toggleStatus.mutationOptions(crud));

  const remove = useMutation(
    orpc.categories.remove.mutationOptions(useRemoveOptions(orpc.categories.key(), CATEGORY_TYPE)),
  );

  return (category: Pick<Category, 'id' | 'name' | 'status'>) =>
    can('website.manage')
      ? [
          {
            label: category.status === 'active' ? 'Deactivate' : 'Activate',
            icon: IconToggleLeft,
            onClick: () => toggle.mutate({ id: category.id }),
          },
          {
            label: 'Delete',
            icon: IconTrash,
            destructive: true,
            onClick: () =>
              void crud
                .confirmDelete(
                  category.name,
                  'Posts lose this category; the ones under it move to the top level.',
                )
                .then(() => remove.mutate({ id: category.id })),
          },
        ]
      : [];
};

export const CategoryActions = ({ contentId }: TRecordSlotProps) => {
  const category = useCategory(contentId).data?.category;
  const actions = useCategoryActions();

  return category ? <MoreMenu ghost actions={actions(category)} /> : null;
};

const CategoryFields = ({ category }: { category: Category }) => {
  const reset = useResetKey(category.updatedAt);

  return (
    <Section title="Category">
      <CategoryForm
        key={reset.key}
        websiteId={category.websiteId}
        category={category}
        onCancel={reset.reset}
      />
    </Section>
  );
};

/** The Detail tab: the category's fields, changed in place and saved with Save. */
export const CategoryDetail = ({ contentId }: TRecordSlotProps) => (
  <Loaded query={useCategory(contentId)}>
    {({ category }) => <CategoryFields category={category} />}
  </Loaded>
);

/** The Translations tab: the category's name and description in the website's other languages. */
export const CategoryTranslations = ({ contentId }: TRecordSlotProps) => (
  <Loaded query={useCategory(contentId)}>
    {({ category }) => (
      <Translations objectType="category" objectId={category.id} websiteId={category.websiteId} />
    )}
  </Loaded>
);
