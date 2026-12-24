import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { reads } from '#/orpc.ts';
import type { PluginMember } from '@erxes/plugin-sdk';
import { readingLanguage, seesAllAuthors } from '../access.ts';
import { Id, Language } from '../inputs.ts';
import { openPost } from '../posts/open.ts';
import { postPath } from '../posts/path.ts';
import { PREVIEW_MINUTES, signEditor, signPreview } from './token.ts';

/** The site's preview page as a URL; one saved without a scheme is taken as https. */
const previewPage = (previewUrl: string) => {
  const address = previewUrl.trim();

  if (!address) return null;

  const withScheme = /^https?:\/\//iu.test(address) ? address : `https://${address}`;

  return URL.canParse(withScheme) ? new URL(withScheme) : null;
};

/**
 * The token that tells the website who opened it from erxes: the member, and whether they edit
 * every writer's posts or only their own. The site shows its Edit links by it.
 */
const editorOf = (member: PluginMember, website: { orgId: string; id: string }) =>
  signEditor({
    orgId: website.orgId,
    websiteId: website.id,
    memberId: member.userId,
    editsAll: seesAllAuthors(member),
  });

/**
 * A link to the post on the website's preview page, as it is saved now, draft or not. The page
 * gets a token that opens only this post in this language for `PREVIEW_MINUTES`, the post's
 * address on the site as `path`, and the member's `editor` token. Null while the website has no
 * preview page.
 */
const get = reads(PERMISSIONS.view)
  .route({
    summary:
      "Gives a link that opens a post, draft or not, on the website's preview page for 15 minutes; null without one",
  })
  .input(z.object({ id: Id, language: Language.optional() }))
  .output(z.object({ url: z.string().nullable(), expiresInMinutes: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const { post, website } = await openPost(tx, member, input.id);
    const page = previewPage(website.previewUrl);

    if (!page) return { url: null, expiresInMinutes: PREVIEW_MINUTES };

    const language = readingLanguage(member, website, input.language);

    page.searchParams.set(
      'token',
      signPreview({ orgId: website.orgId, websiteId: website.id, postId: post.id, language }),
    );
    page.searchParams.set('path', postPath(website, post, language));
    page.searchParams.set('language', language);
    page.searchParams.set('editor', editorOf(member, website));

    return { url: page.href, expiresInMinutes: PREVIEW_MINUTES };
  });

/**
 * A link that opens the published post on the website through its preview page, which learns from
 * its `editor` token who opened it, then goes on to the post's address (`path`). Null while the
 * website has no preview page or the post isn't published.
 */
const open = reads(PERMISSIONS.view)
  .route({
    summary:
      "Gives a link that opens a published post on the website through its preview page, which then shows the member's Edit links; null without one",
  })
  .input(z.object({ id: Id, language: Language.optional() }))
  .output(z.object({ url: z.string().nullable() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const { post, website } = await openPost(tx, member, input.id);
    const page = previewPage(website.previewUrl);

    if (!page || post.status !== 'published') return { url: null };

    const language = readingLanguage(member, website, input.language);

    page.searchParams.set('path', postPath(website, post, language));
    page.searchParams.set('editor', editorOf(member, website));

    return { url: page.href };
  });

export const previewProcedures = { get, open };
