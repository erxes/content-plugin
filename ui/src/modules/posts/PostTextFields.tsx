import { useWatch } from 'react-hook-form';
import { RichTextField, TextareaField, TextInputField } from '~/components/FormFields.tsx';
import { FormCard, FormGrid } from '~/components/FormPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import { type PostDraft, writingStats } from '~/lib/posts.ts';

/** The body's length as it is being written: its words and the minutes they take to read. */
const WritingStats = () => {
  const t = useT();
  const content = useWatch<PostDraft, 'content'>({ name: 'content' });
  const { words, minutes } = writingStats(content);

  if (!words) return null;

  return (
    <p className="text-xs text-muted-foreground">
      {t('Words: {{words}} · {{minutes}} min read', { words, minutes })}
    </p>
  );
};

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
        actions={<WritingStats />}
      >
        <RichTextField name="content" label="Content" hideLabel />
      </FormCard>
    </>
  );
};
