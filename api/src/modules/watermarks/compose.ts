import sharp from 'sharp';
import type { Watermark } from '#/db/schema/shapes.ts';

type Image = ReturnType<typeof sharp>;

/** The image types a watermark goes on, and what each is written back as. */
const WRITERS = {
  'image/jpeg': (image: Image) => image.jpeg({ quality: 90, mozjpeg: true }),
  'image/png': (image: Image) => image.png(),
  'image/webp': (image: Image) => image.webp({ quality: 90 }),
} as const;

type Watermarkable = keyof typeof WRITERS;

/** JPEG, PNG and WebP take a watermark; GIF, SVG and the rest stay as they are. */
export const isWatermarkable = (type: string): type is Watermarkable => type in WRITERS;

/** The gap between the logo and the image's edges, as a share of the image's width. */
const MARGIN = 0.03;

const offsetOf = (
  position: Watermark['position'],
  image: { width: number; height: number },
  logo: { width: number; height: number },
) => {
  const margin = Math.round(image.width * MARGIN);
  const right = image.width - logo.width - margin;
  const bottom = image.height - logo.height - margin;

  switch (position) {
    case 'top-left':
      return { left: margin, top: margin };
    case 'top-right':
      return { left: right, top: margin };
    case 'bottom-left':
      return { left: margin, top: bottom };
    case 'bottom-right':
      return { left: right, top: bottom };
    case 'center':
      return {
        left: Math.round((image.width - logo.width) / 2),
        top: Math.round((image.height - logo.height) / 2),
      };
  }
};

/** The logo at `width` pixels, its alpha scaled to `opacity` percent. */
const logoAt = async (logo: Buffer, width: number, opacity: number) => {
  const { data, info } = await sharp(logo)
    .resize({ width })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (let alpha = 3; alpha < data.length; alpha += 4) {
    data[alpha] = Math.round(((data[alpha] ?? 0) * opacity) / 100);
  }

  const { width: logoWidth, height, channels } = info;

  const png = await sharp(data, { raw: { width: logoWidth, height, channels } })
    .png()
    .toBuffer();

  return { png, width: logoWidth, height };
};

/**
 * The image with the logo drawn on it, in the image's own type, turned upright first as its
 * camera tagged it. An image too small for the logo comes back unchanged.
 */
export const watermarkImage = async (
  image: Buffer,
  type: Watermarkable,
  logo: Buffer,
  { position, size, opacity }: Pick<Watermark, 'position' | 'size' | 'opacity'>,
) => {
  const upright = await sharp(image).rotate().toBuffer({ resolveWithObject: true });
  const { width, height } = upright.info;
  const mark = await logoAt(logo, Math.max(1, Math.round((width * size) / 100)), opacity);

  if (mark.width >= width || mark.height >= height) return image;

  const drawn = sharp(upright.data).composite([
    { input: mark.png, ...offsetOf(position, { width, height }, mark) },
  ]);

  return WRITERS[type](drawn).toBuffer();
};
