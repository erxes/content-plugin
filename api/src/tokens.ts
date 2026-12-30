import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { config } from '#/config.ts';

/** Seconds since 1970 when a token stops working. */
export const Expiry = z.object({ exp: z.number() });

const Parts = z.tuple([z.string().min(1), z.string().min(1)]);

/**
 * Signs and reads one kind of token: a JSON body and its signature, keyed with the plugin's secret
 * and the kind, so a token of one kind never reads as another.
 */
export const tokens = <T extends z.ZodType<{ exp: number }>>(
  kind: string,
  schema: T,
  seconds: number,
) => {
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
