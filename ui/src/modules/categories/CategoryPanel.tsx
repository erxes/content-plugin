import {
  IconAlignLeft,
  IconLetterCase,
  IconLink,
  IconPhoto,
  IconSearch,
  IconTags,
  IconToggleLeft,
  IconTrash,
} from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Input, Textarea, type TRecordDraftProps, type TRecordSlotProps } from 'erxes-ui';
import { useState } from 'react';
import { CustomFieldRows } from '~/components/custom-fields/CustomFieldRows.tsx';
import { useCustomValues } from '~/components/custom-fields/useCustomValues.ts';
import { FormRow, FormSection } from '~/components/FormRow.tsx';
import { MoreMenu } from '~/components/list/RowMenu.tsx';
import { ImagePicker } from '~/components/media/ImageFields.tsx';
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
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { textOf } from '~/lib/format.ts';
import { keywordsOf } from '~/lib/seo.ts';
import { useTerms } from '~/lib/terms.ts';
import type { Attachment, Outputs } from '~/lib/types.ts';
import { savingOf, useCrud } from '~/lib/useCrud.ts';
import { FieldsWebsite } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { useCategoryDelete } from './CategoryDelete.tsx';

export type Category = Outputs['categories']['get']['category'];

/** The category the panel shows; its slots share this one query. */
const useCategory = (id: string) => useQuery(orpc.categories.get.queryOptions({ input: { id } }));

/** What search results and shares show of the category's page, under a heading of their own. */
const SeoRows = ({
  category,
  image,
  onImage,
}: {
  category?: Category;
  image: Attachment | null;
  onImage: (image: Attachment | null) => void;
}) => {
  const t = useT();

  return (
    <FormSection title={t('Search and sharing')}>
      <FormRow
        id="category-seo-title"
        label="SEO title"
        icon={IconSearch}
        hint="Left empty, it is the name."
      >
        <Input id="category-seo-title" name="seoTitle" defaultValue={category?.seoTitle} />
      </FormRow>
      <FormRow
        id="category-seo-description"
        label="SEO description"
        icon={IconAlignLeft}
        hint="Left empty, it is the description."
      >
        <Textarea
          id="category-seo-description"
          name="seoDescription"
          rows={2}
          defaultValue={category?.seoDescription}
        />
      </FormRow>
      <FormRow
        id="category-seo-keywords"
        label="Keywords"
        icon={IconTags}
        hint="What it is about, separated by commas."
      >
        <Input
          id="category-seo-keywords"
          name="seoKeywords"
          defaultValue={category?.seoKeywords.join(', ')}
        />
      </FormRow>
      <FormRow label="SEO image" icon={IconPhoto}>
        <ImagePicker label="SEO image" value={image} withAlt onChange={onImage} />
      </FormRow>
    </FormSection>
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
  const [seoImage, setSeoImage] = useState(category?.seoImage ?? null);
  const { categories } = useTerms(websiteId);

  const done = crud.saveOptions(onSaved);

  const create = useMutation(orpc.categories.create.mutationOptions(done));
  const update = useMutation(orpc.categories.update.mutationOptions(done));

  const custom = useCustomValues({
    websiteId,
    owner: { kind: 'category', id: category?.id, parentId: category?.parentId ?? null },
    saved: category?.customFieldsData ?? [],
  });

  const save = (form: FormData) => {
    const customChange = custom.check();

    if (!customChange) return;

    const slug = textOf(form.get('slug')).trim();

    const fields = {
      name: textOf(form.get('name')),
      description: textOf(form.get('description')),
      parentId: parentOf(form),
      ...(slug ? { slug } : {}),
      seoTitle: textOf(form.get('seoTitle')).trim(),
      seoDescription: textOf(form.get('seoDescription')).trim(),
      seoKeywords: keywordsOf(textOf(form.get('seoKeywords'))),
      seoImage,
      ...customChange,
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
      <FieldsWebsite value={websiteId}>
        <SeoRows category={category} image={seoImage} onImage={setSeoImage} />
      </FieldsWebsite>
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

/**
 * Activate or deactivate, and move to the trash, for its row menu and its panel's header; the
 * trash asks first in `dialog`, which the caller renders.
 */
export const useCategoryActions = (websiteId: string | undefined) => {
  const { can } = useAccess();
  const crud = useCrud(orpc.categories.key());
  const toggle = useMutation(orpc.categories.toggleStatus.mutationOptions(crud));
  const { ask, dialog } = useCategoryDelete(websiteId);

  const actionsOf = (category: Pick<Category, 'id' | 'name' | 'status'>) =>
    can('website.manage')
      ? [
          {
            label: category.status === 'active' ? 'Deactivate' : 'Activate',
            icon: IconToggleLeft,
            onClick: () => toggle.mutate({ id: category.id }),
          },
          {
            label: 'Move to trash',
            icon: IconTrash,
            destructive: true,
            onClick: () => void ask([category]),
          },
        ]
      : [];

  return { actionsOf, ask, dialog };
};

export const CategoryActions = ({ contentId }: TRecordSlotProps) => {
  const category = useCategory(contentId).data?.category;
  const { actionsOf, dialog } = useCategoryActions(category?.websiteId);

  return category ? (
    <>
      <MoreMenu ghost actions={actionsOf(category)} />
      {dialog}
    </>
  ) : null;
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
          owner: { kind: 'category', id: category.id, parentId: category.parentId },
          base: category.customFieldsData,
        }}
      />
    )}
  </Loaded>
);

export { CategoryOrder } from './CategoryOrder.tsx';
