import { useQuery } from '@tanstack/react-query';
import { useWatch } from 'react-hook-form';
import { WatermarkedImage, WatermarkMark } from '~/components/media/WatermarkedImage.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useWebsiteId } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import type { WebsiteSettingsValues } from './websiteSettings.ts';

/** The thumbnail of the website's latest live post that has one, to preview the logo on. */
const useSampleImage = () => {
  const websiteId = useWebsiteId();

  const latest = useQuery(
    orpc.posts.list.queryOptions({
      input: { websiteId, status: 'published', sortField: 'publishedAt', perPage: 20 },
    }),
  );

  return latest.data?.posts.find((post) => post.thumbnail)?.thumbnail ?? null;
};

/** The logo on the website's latest post image, at the chosen place, width and opacity. */
export const WatermarkPreview = () => {
  const t = useT();
  const sample = useSampleImage();

  const [logo, position, size, opacity] = useWatch<
    WebsiteSettingsValues,
    ['watermarkLogo', 'watermarkPosition', 'watermarkSize', 'watermarkOpacity']
  >({ name: ['watermarkLogo', 'watermarkPosition', 'watermarkSize', 'watermarkOpacity'] });

  if (!logo) return null;

  const watermark = { logo, position, size: Number(size), opacity: Number(opacity) };

  return (
    <figure className="flex flex-col gap-2">
      {sample ? (
        <WatermarkedImage
          src={sample.url}
          alt={sample.name}
          watermark={watermark}
          className="w-full max-w-md"
        />
      ) : (
        <div className="relative aspect-video w-full max-w-md overflow-hidden rounded-md border bg-muted">
          <WatermarkMark watermark={watermark} />
        </div>
      )}
      <figcaption className="text-sm text-muted-foreground">
        {t('How images look on the website. Members see the originals in the editor.')}
      </figcaption>
    </figure>
  );
};
