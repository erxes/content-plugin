import { ORPCError } from '@orpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { config } from '#/config.ts';
import { posts } from '#/db/schema/posts.ts';
import { Translated } from '../outputs.ts';
import { notTrashed, postColumns } from '../posts/query.ts';
import { readEditor, readPreview } from '../previews/token.ts';
import { inLanguageOne } from '../translations/fields.ts';
import { PublicPost, presentPosts } from './present.ts';
import { siteReads } from './site.ts';

/**
 * The value with each of the organisation's public file addresses opening for the preview: a
 * draft's files are private, so its image and file links carry the token.
 */
const withPreviewFiles = (orgId: string, token: string, value: unknown): unknown => {
  const files = `${config.publicUrl}/public/files/${encodeURIComponent(orgId)}/`;
  const literal = files.replaceAll(/[.*+?^${}()|[\]\\/]/gu, String.raw`\$&`);
  const address = new RegExp(`${literal}[A-Za-z0-9_-]+`, 'gu');
  const access = `?preview=${encodeURIComponent(token)}`;

  const walk = (each: unknown): unknown => {
    if (typeof each === 'string') return each.replaceAll(address, (found) => `${found}${access}`);

    if (Array.isArray(each)) return each.map(walk);

    // Plain objects only: a date stays a date.
    if (each && typeof each === 'object' && Object.getPrototypeOf(each) === Object.prototype) {
      return Object.fromEntries(Object.entries(each).map(([key, item]) => [key, walk(item)]));
    }

    return each;
  };

  return walk(value);
};

/**
 * The post a member's preview link names, as it is saved now, draft or not, in the link's language.
 * The website's preview page calls it with the `token` from its address; the token lasts 15
 * minutes and opens only that post. Don't cache the answer.
 */
const preview = siteReads
  .route({ method: 'GET', path: '/preview', summary: "A post as a member's preview link shows it" })
  .input(z.object({ token: z.string().min(1).max(2000) }))
  .output(PublicPost.extend(Translated))
  .handler(async ({ input, context: { tx, website } }) => {
    const opened = readPreview(input.token);

    if (opened?.orgId !== website.orgId || opened.websiteId !== website.id) {
      throw new ORPCError('NOT_FOUND', { message: 'This preview link has expired' });
    }

    const [post] = await tx
      .select(postColumns)
      .from(posts)
      .where(and(eq(posts.id, opened.postId), eq(posts.websiteId, website.id), notTrashed));

    if (!post) throw new ORPCError('NOT_FOUND', { message: 'No such post' });

    const translated = await inLanguageOne(tx, 'post', post, opened.language, website.language);
    const [presented] = await presentPosts(tx, website, [translated]);

    if (!presented) throw new ORPCError('NOT_FOUND', { message: 'No such post' });

    return PublicPost.extend(Translated).parse(
      withPreviewFiles(website.orgId, input.token, presented),
    );
  });

/**
 * Who opened the website from erxes: the `editor` token that Preview and Open on the website add to
 * the preview page's address. The site keeps the answer until `expiresAt` and shows an Edit link on
 * the member's own posts, or on every post when `editsAll`; erxes still decides what they open.
 */
const editor = siteReads
  .route({ method: 'GET', path: '/editor', summary: 'The member an editor link names' })
  .input(z.object({ token: z.string().min(1).max(2000) }))
  .output(
    z.object({
      websiteId: z.string(),
      memberId: z.string(),
      editsAll: z.boolean(),
      expiresAt: z.date(),
    }),
  )
  .handler(({ input, context: { website } }) => {
    const opened = readEditor(input.token);

    if (opened?.orgId !== website.orgId || opened.websiteId !== website.id) {
      throw new ORPCError('NOT_FOUND', { message: 'This editor link has expired' });
    }

    return {
      websiteId: opened.websiteId,
      memberId: opened.memberId,
      editsAll: opened.editsAll,
      expiresAt: new Date(opened.exp * 1000),
    };
  });

export const publicPreview = { preview, editor };
