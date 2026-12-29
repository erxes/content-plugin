import { useWatch } from 'react-hook-form';
import { SwitchField } from '~/components/FormFields.tsx';
import { PickField } from '~/components/ListFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { ImageField } from '~/components/media/ImageFields.tsx';
import { SearchCard } from '~/components/SearchCard.tsx';
import { useT } from '~/i18n/i18n.ts';
import { humanize } from '~/lib/format.ts';
import { type PostDraft, REACTIONS } from '~/lib/posts.ts';
import { useWebsiteQuery } from '~/lib/website.ts';

/** The picture that stands for the post. Its watermark switch is in the Watermark card below. */
export const PostThumbnailPanel = () => (
  <FormCard title="Thumbnail" description="Shown in lists of posts and where the post is shared.">
    <ImageField name="thumbnail" label="Thumbnail" hideLabel withAlt />
  </FormCard>
);

/** The reactions readers may leave: the website's, or the post's own. */
const ReactionsCard = () => {
  const t = useT();
  const ownReactions = useWatch<PostDraft, 'ownReactions'>({ name: 'ownReactions' });

  return (
    <FormCard title="Reactions" description="How readers may react to the post.">
      <SwitchField
        name="ownReactions"
        label="Own reactions"
        hint="Off, the post takes the reactions in the website's settings."
      />
      {ownReactions && (
        <PickField
          name="reactions"
          label="Reactions"
          hint="None turns reactions off for this post."
          items={REACTIONS.map((value) => ({ value, label: t(humanize(value)) }))}
          placeholder="Pick reactions"
        />
      )}
    </FormCard>
  );
};

/** Whether visitors may comment on the post, while the website takes comments. */
const CommentsCard = ({ websiteId }: { websiteId: string }) =>
  useWebsiteQuery(websiteId)?.allowComments ? (
    <FormCard title="Comments" description="Whether visitors may comment on the post.">
      <SwitchField
        name="commentsOpen"
        label="Take comments"
        hint="Off, the comments already there still show."
      />
    </FormCard>
  ) : null;

/** The SEO tab: search and sharing, then in the default language reactions and comments. */
export const PostSeoPanel = ({
  websiteId,
  isDefault,
}: {
  websiteId: string;
  isDefault: boolean;
}) => (
  <>
    <SearchCard
      title="title"
      description="excerpt"
      hints={{
        title: "The post's title until you change it.",
        description: 'The summary until you change it.',
      }}
      isDefault={isDefault}
    />
    {isDefault && (
      <>
        <ReactionsCard />
        <CommentsCard websiteId={websiteId} />
      </>
    )}
  </>
);
