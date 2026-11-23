import { useWatch } from 'react-hook-form';
import { ChoiceField } from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { TermPickField } from '~/components/TermPicker.tsx';
import type { PostDraft } from '~/lib/posts.ts';
import { useTerms } from '~/lib/terms.ts';

/** The post's type, categories and tags. */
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
    <FormCard title="Organise" description="Where the post is listed on the site.">
      {typeChoices.length > 1 && <ChoiceField name="type" label="Type" choices={typeChoices} />}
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
