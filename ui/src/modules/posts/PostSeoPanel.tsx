import { PickField, TextareaField, TextInputField } from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import { humanize } from '~/lib/format.ts';
import { REACTIONS } from '~/lib/posts.ts';

/** Search engine text, media and the reactions readers may leave. */
export const PostSeoPanel = () => {
  const t = useT();

  return (
    <FormCard
      title="Search and media"
      description="What search results show, and the post's media."
    >
      <TextInputField name="seoTitle" label="SEO title" hint="Left empty, the title is used." />
      <TextareaField name="seoDescription" label="SEO description" rows={2} />
      <TextInputField name="thumbnailUrl" label="Thumbnail URL" type="url" />
      <TextInputField name="videoUrl" label="Video URL" type="url" />
      <PickField
        name="reactions"
        label="Reactions"
        items={REACTIONS.map((value) => ({ value, label: t(humanize(value)) }))}
        placeholder="Pick reactions"
      />
    </FormCard>
  );
};
