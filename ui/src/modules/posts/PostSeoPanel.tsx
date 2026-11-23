import { PickField, TextareaField, TextInputField } from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { ImageField } from '~/components/media/ImageFields.tsx';
import { useT } from '~/i18n/i18n.ts';
import { humanize } from '~/lib/format.ts';
import { REACTIONS } from '~/lib/posts.ts';

/** The picture that stands for the post. */
export const PostThumbnailPanel = () => (
  <FormCard title="Thumbnail" description="Shown in lists of posts and where the post is shared.">
    <ImageField name="thumbnail" label="Thumbnail" hideLabel />
  </FormCard>
);

/** Search engine text and the reactions readers may leave. */
export const PostSeoPanel = () => {
  const t = useT();

  return (
    <FormCard
      title="Search and reactions"
      description="What search results show, and how readers react."
    >
      <TextInputField name="seoTitle" label="SEO title" hint="Left empty, the title is used." />
      <TextareaField name="seoDescription" label="SEO description" rows={2} />
      <PickField
        name="reactions"
        label="Reactions"
        items={REACTIONS.map((value) => ({ value, label: t(humanize(value)) }))}
        placeholder="Pick reactions"
      />
    </FormCard>
  );
};
