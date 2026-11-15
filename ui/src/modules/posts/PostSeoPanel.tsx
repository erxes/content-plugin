import { PickField, TextareaField, TextField } from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { humanize } from '~/lib/format.ts';
import { REACTIONS } from '~/lib/posts.ts';

const REACTION_ITEMS = REACTIONS.map((value) => ({ value, label: humanize(value) }));

/** Search engine text, media and the reactions readers may leave. */
export const PostSeoPanel = () => (
  <FormCard title="Search and media" description="What search results show, and the post's media.">
    <TextField name="seoTitle" label="SEO title" hint="Left empty, the title is used." />
    <TextareaField name="seoDescription" label="SEO description" rows={2} />
    <TextField name="thumbnailUrl" label="Thumbnail URL" type="url" />
    <TextField name="videoUrl" label="Video URL" type="url" />
    <PickField
      name="reactions"
      label="Reactions"
      items={REACTION_ITEMS}
      placeholder="Pick reactions"
    />
  </FormCard>
);
