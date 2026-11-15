import { ChoiceField, PickField } from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { useTerms } from '~/lib/terms.ts';

/** The post's type, categories and tags. */
export const PostTermsPanel = ({ websiteId }: { websiteId: string }) => {
  const { types, categories, tags } = useTerms(websiteId);
  const typeChoices = [
    { value: 'post', label: 'Post' },
    ...types.map((type) => ({ value: type.code, label: type.label })),
  ];

  return (
    <FormCard title="Organise" description="Where the post is listed on the site.">
      {types.length > 0 && <ChoiceField name="type" label="Type" choices={typeChoices} />}
      <PickField
        name="categoryIds"
        label="Categories"
        items={categories.map((item) => ({ value: item.id, label: item.name }))}
        placeholder={categories.length ? 'Pick categories' : 'No categories yet'}
      />
      <PickField
        name="tagIds"
        label="Tags"
        items={tags.map((item) => ({ value: item.id, label: item.name }))}
        placeholder={tags.length ? 'Pick tags' : 'No tags yet'}
      />
    </FormCard>
  );
};
