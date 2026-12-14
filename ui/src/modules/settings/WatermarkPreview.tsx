import { useQuery } from '@tanstack/react-query';
import { cn, readImage } from 'erxes-ui';
import { useWatch } from 'react-hook-form';
import { useT } from '~/i18n/i18n.ts';
import { useWebsiteId } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import type { WebsiteSettingsValues } from './websiteSettings.ts';

/** Where the logo sits, as the API's `compose.ts` places it. */
const PLACES = {
  'top-left': 'items-start justify-start',
  'top-right': 'items-start justify-end',
  'bottom-left': 'items-end justify-start',
  'bottom-right': 'items-end justify-end',
  center: 'items-center justify-center',
} as const;

/** The gap the API leaves between the logo and the edges: 3 % of the image's width on each side. */
const MARGIN = 3;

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

/**
 * The logo on the website's latest post image, at the chosen place, width and opacity, as the
 * website gets it. Padding in percent is a share of the width on every side, as the API's margin.
 */
export const WatermarkPreview = () => {
  const t = useT();
  const sample = useSampleImage();

  const [logo, position, size, opacity] = useWatch<
    WebsiteSettingsValues,
    ['watermarkLogo', 'watermarkPosition', 'watermarkSize', 'watermarkOpacity']
  >({ name: ['watermarkLogo', 'watermarkPosition', 'watermarkSize', 'watermarkOpacity'] });

  if (!logo) return null;

  return (
    <figure className="flex flex-col gap-2">
      <div className="relative w-full max-w-md overflow-hidden rounded-md border bg-muted">
        {sample ? (
          <img src={readImage(sample.url)} alt={sample.name} className="block h-auto w-full" />
        ) : (
          <div className="aspect-video w-full" />
        )}
        <div
          className={cn('absolute inset-0 flex p-(--mark-margin)', PLACES[position])}
          style={{
            '--mark-margin': `${MARGIN}%`,
            // A share of the padded box, so the logo is `size` % of the whole image's width.
            '--mark-width': `${Number(size) / (1 - (2 * MARGIN) / 100)}%`,
            '--mark-opacity': `${opacity}%`,
          }}
        >
          <img
            src={readImage(logo.url)}
            alt={t('Watermark')}
            className="w-(--mark-width) opacity-(--mark-opacity)"
          />
        </div>
      </div>
      <figcaption className="text-sm text-muted-foreground">
        {t('How images look on the website. Members see the originals in the editor.')}
      </figcaption>
    </figure>
  );
};
