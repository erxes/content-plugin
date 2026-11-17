import { ChoiceField } from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { TermPickField } from '~/components/TermPicker.tsx';
import { useTerms } from '~/lib/terms.ts';

/** The post's type, categories and tags. */
export const PostTermsPanel = ({ websiteId }: { websiteId: string }) => {
  const { types } = useTerms(websiteId);

  const typeChoices = [
    { value: 'post', label: 'Post' },
    ...types.map((type) => ({ value: type.code, label: type.label })),
  ];

  return (
    <FormCard title="Organise" description="Where the post is listed on the site.">
      {types.length > 0 && <ChoiceField name="type" label="Type" choices={typeChoices} />}
      <TermPickField
        name="categoryIds"
        label="Categories"
        websiteId={websiteId}
        kind="category"
        placeholder="Pick categories"
      />
      <TermPickField
        name="tagIds"
        label="Tags"
        websiteId={websiteId}
        kind="tag"
        placeholder="Pick tags"
      />
    </FormCard>
  );
};
