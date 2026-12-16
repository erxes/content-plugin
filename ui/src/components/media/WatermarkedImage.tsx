import { cn, readImage } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useT } from '~/i18n/i18n.ts';
import type { Website } from '~/lib/types.ts';

/** The website's watermark: its logo, where it sits, its width in % of the image, its opacity. */
export type WatermarkLook = NonNullable<Website['watermark']>;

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

/**
 * The logo laid over the image beneath it, at its place, width and opacity, as the website gets
 * it. Padding in percent is a share of the width on every side, as the API's margin.
 */
export const WatermarkMark = ({ watermark }: { watermark: WatermarkLook }) => {
  const t = useT();

  return (
    <div
      className={cn('absolute inset-0 flex p-(--mark-margin)', PLACES[watermark.position])}
      style={{
        '--mark-margin': `${MARGIN}%`,
        // A share of the padded box, so the logo is `size` % of the whole image's width.
        '--mark-width': `${watermark.size / (1 - (2 * MARGIN) / 100)}%`,
        '--mark-opacity': `${watermark.opacity}%`,
      }}
    >
      <img
        src={readImage(watermark.logo.url)}
        alt={t('Watermark')}
        className="w-(--mark-width) opacity-(--mark-opacity)"
      />
    </div>
  );
};

/**
 * An image as the website shows it: with the logo drawn over it while `watermark` is given. Only
 * a preview: members keep the original, and the website gets a copy once the post is live. A
 * `framed` one sits whole in a frame of a set height, so images side by side line up; the logo
 * stays on the image itself, where the website puts it. `children` go over the frame's corner.
 */
export const WatermarkedImage = ({
  src,
  alt,
  watermark,
  framed = false,
  className,
  children,
}: {
  src: string;
  alt: string;
  watermark: WatermarkLook | null;
  framed?: boolean;
  className?: string;
  children?: ReactNode;
}) => {
  const image = (
    <div className={cn('relative', framed && 'max-w-full')}>
      <img
        src={readImage(src)}
        alt={alt}
        className={cn('block', framed ? 'max-h-36 max-w-full' : 'h-auto w-full')}
      />
      {watermark && <WatermarkMark watermark={watermark} />}
    </div>
  );

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-md border bg-muted',
        framed && 'flex h-36 items-center justify-center',
        className,
      )}
    >
      {image}
      {children}
    </div>
  );
};
