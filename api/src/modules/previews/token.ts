import { z } from 'zod';
import { Expiry, tokens } from '#/tokens.ts';

/** How long a preview link works. */
export const PREVIEW_MINUTES = 15;

/** How long the website shows a member its Edit links after they open it from erxes. */
export const EDITOR_DAYS = 30;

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
