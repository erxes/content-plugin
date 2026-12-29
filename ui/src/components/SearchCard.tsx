import { useWatch } from 'react-hook-form';
import { oneFile } from '~/lib/files.ts';
import { FollowingTextField } from './FollowingTextField.tsx';
import { TextInputField } from './FormFields.tsx';
import { FormCard } from './FormPage.tsx';
import { ImageField } from './media/ImageFields.tsx';

const textOf = (value: unknown) => (typeof value === 'string' ? value : '');

/**
 * What search results and shares show of a post or a page. The title, description and image read
 * the record's own (the form's `title`, `description` and `thumbnail` paths) until changed here,
 * as the website does. Another language has its own title and description only.
 */
export const SearchCard = ({
  title,
  description,
  hints,
  isDefault = true,
}: {
  title: string;
  description: string;
  /** English source text: what the title and the description read until changed. */
  hints: { title: string; description: string };
  isDefault?: boolean;
}) => {
  const ownTitle: unknown = useWatch({ name: title });
  const ownDescription: unknown = useWatch({ name: description });
  const thumbnail: unknown = useWatch({ name: 'thumbnail' });

  return (
    <FormCard title="Search and sharing" description="What search results and shared links show.">
      <FollowingTextField
        name="seoTitle"
        label="SEO title"
        source={textOf(ownTitle)}
        hint={hints.title}
      />
      <FollowingTextField
        name="seoDescription"
        label="SEO description"
        source={textOf(ownDescription)}
        rows={3}
        hint={hints.description}
      />
      {isDefault && (
        <>
          <TextInputField
            name="seoKeywords"
            label="Keywords"
            hint="What it is about, separated by commas."
          />
          <ImageField
            name="seoImage"
            label="SEO image"
            fallback={oneFile(thumbnail)}
            withAlt
            hint="The thumbnail until you replace it."
          />
        </>
      )}
    </FormCard>
  );
};
