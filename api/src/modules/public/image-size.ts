import { z } from 'zod';

/** Where core keeps images on Cloudflare: `https://imagedelivery.net/<account>/<image>/<variant>`. */
const CLOUDFLARE_IMAGE = /^(https:\/\/imagedelivery\.net\/[^/]+\/.+)\/public$/u;

const Width = z.coerce.number().int().min(16).max(4096);

/** An image's storage link at the width a website asks for (`?w=800`) where the storage resizes; else the link as it is. */
export const sizedLink = (url: string, asked: unknown) => {
  const width = Width.safeParse(asked);

  return width.success ? url.replace(CLOUDFLARE_IMAGE, `$1/w=${width.data}`) : url;
};
