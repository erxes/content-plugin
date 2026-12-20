import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { config } from '#/config.ts';

/** How long a preview link works. */
export const PREVIEW_MINUTES = 15;

/** How long the website shows a member its Edit links after they open it from erxes. */
export const EDITOR_DAYS = 30;

/** Seconds since 1970 when a token stops working. */
const Expiry = z.object({ exp: z.number() });

/** What a preview token opens: one post of one website, in one language. */
const Preview = Expiry.extend({
  orgId: z.string(),
  websiteId: z.string(),
  postId: z.string(),
  language: z.string(),
});

/** Who an editor token names: a member of the website, and whether they edit every writer's posts. */
const Editor = Expiry.extend({
  orgId: z.string(),
  websiteId: z.string(),
  memberId: z.string(),
  editsAll: z.boolean(),
});

export type Preview = z.infer<typeof Preview>;

export type Editor = z.infer<typeof Editor>;

const Parts = z.tuple([z.string().min(1), z.string().min(1)]);

/**
 * Signs and reads one kind of token: a JSON body and its signature, keyed with the plugin's secret
 * and the kind, so a token of one kind never reads as another.
 */
const tokens = <T extends z.ZodType<{ exp: number }>>(kind: string, schema: T, seconds: number) => {
  const signatureOf = (body: string) =>
    createHmac('sha256', `content-${kind}:${config.pluginSecret}`).update(body).digest();

  return {
    sign: (value: Omit<z.infer<T>, 'exp'>, now = Date.now()) => {
      const exp = Math.floor(now / 1000) + seconds;
      const body = Buffer.from(JSON.stringify({ ...value, exp })).toString('base64url');

      return `${body}.${signatureOf(body).toString('base64url')}`;
    },
    /** What the token says, or null when it is not one of ours or has expired. */
    read: (token: string, now = Date.now()): z.infer<T> | null => {
      const parts = Parts.safeParse(token.split('.'));

      if (!parts.success) return null;

      const [body, signature] = parts.data;
      const expected = signatureOf(body);
      const given = Buffer.from(signature, 'base64url');

      if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

      // The signature shows the plugin wrote the body, so it is JSON.
      const json = schema.safeParse(JSON.parse(Buffer.from(body, 'base64url').toString()));

      return json.success && json.data.exp * 1000 > now ? json.data : null;
    },
  };
};

const previews = tokens('preview', Preview, PREVIEW_MINUTES * 60);
const editors = tokens('editor', Editor, EDITOR_DAYS * 24 * 60 * 60);

/** A token that opens the post for `PREVIEW_MINUTES`, signed with the plugin's secret. */
export const signPreview = previews.sign;

/** What the preview token opens, or null when it is not one of ours or has expired. */
export const readPreview = previews.read;

/** A token that tells the website, for `EDITOR_DAYS`, that a member of it opened it from erxes. */
export const signEditor = editors.sign;

/** Who the editor token names, or null when it is not one of ours or has expired. */
export const readEditor = editors.read;
