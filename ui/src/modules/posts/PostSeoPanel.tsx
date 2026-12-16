import { useWatch } from 'react-hook-form';
import { FollowingTextField } from '~/components/FollowingTextField.tsx';
import { PickField, SwitchField, TextInputField } from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { ImageField } from '~/components/media/ImageFields.tsx';
import { useT } from '~/i18n/i18n.ts';
import { humanize } from '~/lib/format.ts';
import { type PostDraft, REACTIONS } from '~/lib/posts.ts';
import { useWebsite } from '~/lib/website.ts';

/**
 * The picture that stands for the post. While the website has a watermark, a switch says whether
 * it goes on this picture once the post is live.
 */
export const PostThumbnailPanel = () => {
  const { website } = useWebsite();
  const thumbnail = useWatch<PostDraft, 'thumbnail'>({ name: 'thumbnail' });

  return (
    <FormCard title="Thumbnail" description="Shown in lists of posts and where the post is shared.">
      <ImageField name="thumbnail" label="Thumbnail" hideLabel />
      {website?.watermark && thumbnail && (
        <SwitchField
          name="thumbnailWatermark"
          label="Watermark"
          hint="The website's watermark goes on it once the post is published."
        />
      )}
    </FormCard>
  );
};

/**
 * What search results and shares show. The title, description and image read the post's own
 * until changed here, as the website does.
 */
const SearchCard = () => {
  const [title, excerpt, thumbnail] = useWatch<PostDraft, ['title', 'excerpt', 'thumbnail']>({
    name: ['title', 'excerpt', 'thumbnail'],
  });

  return (
    <FormCard title="Search and sharing" description="What search results and shared links show.">
      <FollowingTextField
        name="seoTitle"
        label="SEO title"
        source={title}
        hint="The post's title until you change it."
      />
      <FollowingTextField
        name="seoDescription"
        label="SEO description"
        source={excerpt}
        rows={3}
        hint="The summary until you change it."
      />
      <TextInputField
        name="seoKeywords"
        label="Keywords"
        hint="What the post is about, separated by commas."
      />
      <ImageField
        name="seoImage"
        label="SEO image"
        fallback={thumbnail}
        hint="The thumbnail until you replace it."
      />
    </FormCard>
  );
};

/** The reactions readers may leave. */
const ReactionsCard = () => {
  const t = useT();

  return (
    <FormCard title="Reactions" description="How readers may react to the post.">
      <PickField
        name="reactions"
        label="Reactions"
        hideLabel
        items={REACTIONS.map((value) => ({ value, label: t(humanize(value)) }))}
        placeholder="Pick reactions"
      />
    </FormCard>
  );
};

/** The SEO tab: search and sharing, then reactions. */
export const PostSeoPanel = () => (
  <>
    <SearchCard />
    <ReactionsCard />
  </>
);
