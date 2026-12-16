import { TextareaField, TextInputField } from '~/components/FormFields.tsx';
import { RichTextField } from '~/components/RichTextField.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { PostWritingStats } from './PostWritingStats.tsx';

/**
 * The editor's title row: the title over the body's two thirds and, in the default language, the
 * address over the settings' third. Each language has its own title.
 */
export const PostTitleCard = ({ isDefault }: { isDefault: boolean }) => (
  <FormCard title="Post" description="The title and address readers see.">
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div className="min-w-0 lg:col-span-2">
        <TextInputField name="title" label="Title" />
      </div>
      {isDefault && (
        <TextInputField name="slug" label="Slug" hint="Left empty, it follows the title." />
      )}
    </div>
  </FormCard>
);

/** The language's summary, which lists of posts show. */
export const PostSummaryCard = () => (
  <FormCard title="Summary" description="Shown in lists of posts and in search results.">
    <TextareaField
      name="excerpt"
      label="Excerpt"
      hint="Left empty, it is the content's start."
      rows={3}
    />
  </FormCard>
);

/** The language's body, across the card's full width. */
export const PostContentCard = () => (
  <FormCard
    title="Content"
    description="Type / for headings, lists, tables, images and files."
    actions={<PostWritingStats />}
    grow
  >
    <RichTextField name="content" label="Content" hideLabel tall />
  </FormCard>
);
