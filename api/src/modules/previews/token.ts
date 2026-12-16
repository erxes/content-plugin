import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { config } from '#/config.ts';

/** How long a preview link works. */
export const PREVIEW_MINUTES = 15;

/** What a preview token opens: one post of one website, in one language. */
const Preview = z.object({
  orgId: z.string(),
  websiteId: z.string(),
  postId: z.string(),
  language: z.string(),
  /** Seconds since 1970 when the token stops working. */
  exp: z.number(),
});

export type Preview = z.infer<typeof Preview>;

const signatureOf = (body: string) =>
  createHmac('sha256', `content-preview:${config.pluginSecret}`).update(body).digest();

/** A token that opens the post for `PREVIEW_MINUTES`, signed with the plugin's secret. */
export const signPreview = (preview: Omit<Preview, 'exp'>, now = Date.now()) => {
  const exp = Math.floor(now / 1000) + PREVIEW_MINUTES * 60;
  const body = Buffer.from(JSON.stringify({ ...preview, exp })).toString('base64url');

  return `${body}.${signatureOf(body).toString('base64url')}`;
};

const Parts = z.tuple([z.string().min(1), z.string().min(1)]);

/** What the token opens, or null when it is not one of ours or has expired. */
export const readPreview = (token: string, now = Date.now()): Preview | null => {
  const parts = Parts.safeParse(token.split('.'));

  if (!parts.success) return null;

  const [body, signature] = parts.data;
  const expected = signatureOf(body);
  const given = Buffer.from(signature, 'base64url');

  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  // The signature shows the plugin wrote the body, so it is JSON.
  const json = Preview.safeParse(JSON.parse(Buffer.from(body, 'base64url').toString()));

  if (!json.success || json.data.exp * 1000 <= now) return null;

  return json.data;
};
