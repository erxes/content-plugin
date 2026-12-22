import { useQuery } from '@tanstack/react-query';
import { Badge, Switch } from 'erxes-ui';
import { useId } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { FormCard } from '~/components/FormPage.tsx';
import { type WatermarkLook, WatermarkedImage } from '~/components/media/WatermarkedImage.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { Post, PostDraft } from '~/lib/posts.ts';
import { coreFileIdOf, imagesIn } from '~/lib/watermarks.ts';
import type { Website } from '~/lib/types.ts';
import { isNewsroom, useWebsite } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';

/** Whether the website's watermark reaches the post: it went live after it was turned on, or isn't live yet. */
const takesWatermark = (post: Post | undefined, website: Website) =>
  !post?.publishedAt ||
  !website.watermarkSince ||
  new Date(post.publishedAt) >= new Date(website.watermarkSince);

/** One image, as the website will show it, with its switch and whether the website has the copy. */
const Tile = ({
  src,
  label,
  on,
  onChange,
  watermark,
  copied,
}: {
  src: string;
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
  watermark: WatermarkLook;
  copied: boolean;
}) => {
  const t = useT();
  const id = useId();

  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <WatermarkedImage src={src} alt={label} watermark={on ? watermark : null} framed>
        {on && copied && (
          <Badge variant="success" className="absolute top-1.5 left-1.5">
            {t('On the website')}
          </Badge>
        )}
      </WatermarkedImage>
      <figcaption className="flex min-w-0 items-center gap-2 text-sm">
        <Switch id={id} checked={on} onCheckedChange={onChange} />
        <label htmlFor={id} className="truncate">
          {label}
        </label>
      </figcaption>
    </figure>
  );
};

/** Which of the images shown the website already gets watermarked; none for a post not saved yet. */
const useCopies = (post: Post | undefined, fileIds: string[]) => {
  const query = useQuery({
    ...orpc.watermarks.copies.queryOptions({ input: { postId: post?.id ?? '', fileIds } }),
    enabled: Boolean(post) && fileIds.length > 0,
  });

  return new Set(query.data?.fileIds);
};

/**
 * The website's watermark on the post's images: the thumbnail, and each image in the body and its
 * galleries, previewed with the logo drawn over it and switched on or off one by one. Members keep
 * editing the originals; the website gets watermarked copies once the post is published.
 */
export const PostWatermarkCard = ({ post }: { post?: Post }) => {
  const t = useT();
  const { website } = useWebsite();
  const { setValue } = useFormContext<PostDraft>();

  const [thumbnail, thumbnailOn, content, gallery, off] = useWatch<
    PostDraft,
    ['thumbnail', 'thumbnailWatermark', 'content', 'images', 'watermarkOff']
  >({ name: ['thumbnail', 'thumbnailWatermark', 'content', 'images', 'watermarkOff'] });

  const images = imagesIn(content, gallery);
  const thumbnailId = thumbnail ? coreFileIdOf(thumbnail.url) : undefined;

  const copies = useCopies(post, [
    ...(thumbnailId ? [thumbnailId] : []),
    ...images.map((image) => image.fileId),
  ]);

  const watermark = website?.watermark;

  // A company's website puts no watermark on images, though one is saved from its news days.
  if (!website || !isNewsroom(website) || !watermark || (!thumbnail && !images.length)) {
    return null;
  }

  if (!takesWatermark(post, website)) {
    return (
      <FormCard
        title="Watermark"
        description="This post went live before the website's watermark was turned on, so the website shows its images as they are."
      />
    );
  }

  const turn = (fileId: string, on: boolean) =>
    setValue(
      'watermarkOff',
      on ? off.filter((id) => id !== fileId) : [...new Set([...off, fileId])],
      { shouldDirty: true },
    );

  return (
    <FormCard
      title="Watermark"
      description="The website's logo goes on each image switched on once the post is published. The previews show how the website will show them; you keep editing the originals."
    >
      <div className="grid grid-cols-2 gap-3">
        {thumbnail && (
          <Tile
            src={thumbnail.url}
            label={t('Thumbnail')}
            on={thumbnailOn}
            onChange={(on) => setValue('thumbnailWatermark', on, { shouldDirty: true })}
            watermark={watermark}
            copied={Boolean(thumbnailId && copies.has(thumbnailId))}
          />
        )}
        {images.map((image, index) => (
          <Tile
            key={image.fileId}
            src={image.src}
            label={t('Image {{number}}', { number: index + 1 })}
            on={!off.includes(image.fileId)}
            onChange={(on) => turn(image.fileId, on)}
            watermark={watermark}
            copied={copies.has(image.fileId)}
          />
        ))}
      </div>
    </FormCard>
  );
};
