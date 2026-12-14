import {
  IconAlignLeft,
  IconLetterCase,
  IconLink,
  IconToggleLeft,
  IconTrash,
} from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Input, Textarea, type TRecordDraftProps, type TRecordSlotProps } from 'erxes-ui';
import { CustomFieldRows } from '~/components/custom-fields/CustomFieldRows.tsx';
import { useCustomValues } from '~/components/custom-fields/useCustomValues.ts';
import { FormRow } from '~/components/FormRow.tsx';
import { MoreMenu } from '~/components/list/RowMenu.tsx';
import { ParentRow, parentOf } from '~/components/ParentRow.tsx';
import {
  draftWebsiteId,
  Loaded,
  NoWebsite,
  PanelTitle,
  DetailForm,
  useResetKey,
} from '~/components/Panel.tsx';
import { RecordForm } from '~/components/RecordForm.tsx';
import { Translations } from '~/components/Translations.tsx';
import { useAccess } from '~/lib/access.tsx';
import { textOf } from '~/lib/format.ts';
import { useTerms } from '~/lib/terms.ts';
import type { Outputs } from '~/lib/types.ts';
import { CATEGORY_TYPE } from '~/lib/records.ts';
import { savingOf, useCrud, useRemoveOptions } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';

export type Category = Outputs['categories']['get']['category'];

/** The category the panel shows; its slots share this one query. */
const useCategory = (id: string) => useQuery(orpc.categories.get.queryOptions({ input: { id } }));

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
  const { categories } = useTerms(websiteId);

  const done = crud.saveOptions(onSaved);

  const create = useMutation(orpc.categories.create.mutationOptions(done));
  const update = useMutation(orpc.categories.update.mutationOptions(done));

  const custom = useCustomValues({
    websiteId,
    owner: { kind: 'category', id: category?.id },
    saved: category?.customFieldsData ?? [],
  });

  const save = (form: FormData) => {
    const customFieldsData = custom.check();

    if (!customFieldsData) return;

    const slug = textOf(form.get('slug')).trim();

    const fields = {
      name: textOf(form.get('name')),
      description: textOf(form.get('description')),
      parentId: parentOf(form),
      ...(slug ? { slug } : {}),
      customFieldsData,
    };

    if (category) update.mutate({ id: category.id, ...fields });
    else create.mutate({ websiteId, ...fields });
  };

  return (
    <RecordForm
      busy={savingOf(create, update)}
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
      <ParentRow items={categories} selfId={category?.id} initial={category?.parentId ?? null} />
      <FormRow id="category-description" label="Description" icon={IconAlignLeft}>
        <Textarea
          id="category-description"
          name="description"
          rows={3}
          defaultValue={category?.description}
        />
      </FormRow>
      <CustomFieldRows {...custom} />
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
    <DetailForm>
      <CategoryForm
        key={reset.key}
        websiteId={category.websiteId}
        category={category}
        onCancel={reset.reset}
      />
    </DetailForm>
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
      <Translations
        objectType="category"
        objectId={category.id}
        websiteId={category.websiteId}
        custom={{
          owner: { kind: 'category', id: category.id },
          base: category.customFieldsData,
        }}
      />
    )}
  </Loaded>
);

export { CategoryOrder } from './CategoryOrder.tsx';
