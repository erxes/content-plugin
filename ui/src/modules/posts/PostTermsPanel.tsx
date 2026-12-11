import { useWatch } from 'react-hook-form';
import { CategoryTree } from '~/components/CategoryTree.tsx';
import { ChoiceField, FormField } from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { TermPickField } from '~/components/TermPicker.tsx';
import type { PostDraft } from '~/lib/posts.ts';
import { useTerms } from '~/lib/terms.ts';

const idsOf = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

/** The post's categories, as a tree of checkboxes in a card of its own. */
const CategoriesCard = ({ websiteId }: { websiteId: string }) => {
  const { categories } = useTerms(websiteId);

  return (
    <FormCard title="Categories" description="The sections of the site the post is listed in.">
      <FormField
        name="categoryIds"
        label="Categories"
        hideLabel
        render={(field) => (
          <CategoryTree
            categories={categories}
            value={idsOf(field.value)}
            onChange={field.onChange}
          />
        )}
      />
    </FormCard>
  );
};

/** The post's categories, then its type and tags. */
export const PostTermsPanel = ({ websiteId }: { websiteId: string }) => {
  const { types } = useTerms(websiteId);
  const current = useWatch<PostDraft, 'type'>({ name: 'type' });

  // A turned-off type takes no new posts, but a post of that type keeps showing it.
  const typeChoices = [
    { value: 'post', label: 'Post' },
    ...types
      .filter((type) => type.isActive || type.code === current)
      .map((type) => ({ value: type.code, label: type.label })),
  ];

  return (
    <>
      <CategoriesCard websiteId={websiteId} />
      <FormCard title="Organise" description="Where the post is listed on the site.">
        {typeChoices.length > 1 && <ChoiceField name="type" label="Type" choices={typeChoices} />}
        <TermPickField
          name="tagIds"
          label="Tags"
          websiteId={websiteId}
          kind="tag"
          placeholder="Pick tags"
        />
      </FormCard>
    </>
  );
};
