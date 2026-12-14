import { RichTextField, TextareaField, TextInputField } from '~/components/FormFields.tsx';
import { FormCard, FormGrid } from '~/components/FormPage.tsx';
import { PostWritingStats } from './PostWritingStats.tsx';

/** Title, address, summary and body: the text each language has its own of. */
export const PostTextFields = ({ isDefault }: { isDefault: boolean }) => {
  const title = <TextInputField name="title" label="Title" />;

  return (
    <>
      <FormCard title="Post" description="The title, address and summary readers see.">
        {isDefault ? (
          <FormGrid>
            {title}
            <TextInputField name="slug" label="Slug" hint="Left empty, it follows the title." />
          </FormGrid>
        ) : (
          title
        )}
        <TextareaField
          name="excerpt"
          label="Excerpt"
          hint="Left empty, it is the content's start."
          rows={3}
        />
      </FormCard>
      {/* The body is long, so it takes the card's full width under the card's own title. */}
      <FormCard
        title="Content"
        description="Type / for headings, lists, tables, images and files."
        actions={<PostWritingStats />}
      >
        <RichTextField name="content" label="Content" hideLabel />
      </FormCard>
    </>
  );
};
