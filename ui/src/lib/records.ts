import type { TRecordContacts } from 'erxes-ui';
import { client, orpc, PLUGIN } from '~/orpc.ts';

/**
 * The plugin's records core's side panel opens (`CONFIG.recordTypes`):
 * `useOpenRecord().open({ contentType: TAG_TYPE, contentId })`.
 */
export const POST_TYPE = `${PLUGIN}:post`;
export const TAG_TYPE = `${PLUGIN}:tag`;
export const CATEGORY_TYPE = `${PLUGIN}:category`;
export const MENU_TYPE = `${PLUGIN}:menu`;
export const MENU_LIST_TYPE = `${PLUGIN}:menu-list`;
export const POST_KIND_TYPE = `${PLUGIN}:post-type`;
export const FIELD_GROUP_TYPE = `${PLUGIN}:field-group`;
export const WEBSITE_TYPE = `${PLUGIN}:website`;
export const PLACEMENT_TYPE = `${PLUGIN}:banner-placement`;
export const ROLE_TYPE = `${PLUGIN}:role`;
export const REDIRECT_TYPE = `${PLUGIN}:redirect`;
export const FILE_TYPE = `${PLUGIN}:file`;
export const FILE_FOLDER_TYPE = `${PLUGIN}:file-folder`;

/**
 * The records' timelines in core: the manifest's `timelines` types, for the Activity tab
 * (`activity`) and the editors' `ActivityCard`.
 */
export const POST_TIMELINE = `${PLUGIN}.post`;
export const PAGE_TIMELINE = `${PLUGIN}.page`;
export const WEBSITE_TIMELINE = `${PLUGIN}.website`;

/** The part of `/content/record/<kind>/<id>` that names each type. */
export const RECORD_KINDS = {
  tag: TAG_TYPE,
  category: CATEGORY_TYPE,
  menu: MENU_TYPE,
  'menu-list': MENU_LIST_TYPE,
  'post-type': POST_KIND_TYPE,
  'field-group': FIELD_GROUP_TYPE,
  website: WEBSITE_TYPE,
  'banner-placement': PLACEMENT_TYPE,
  role: ROLE_TYPE,
  redirect: REDIRECT_TYPE,
  file: FILE_TYPE,
  'file-folder': FILE_FOLDER_TYPE,
} as const;

export type RecordKind = keyof typeof RECORD_KINDS;

/** Where a record expands to: its panel at full size (`RecordRoute` in `Content.tsx`). */
export const recordPath = (kind: RecordKind) => (id: string) =>
  `/${PLUGIN}/record/${kind}/${encodeURIComponent(id)}`;

/** A post expands to its editor, by way of `/content/post/<id>`, which finds its website. */
export const postPath = (id: string) => `/${PLUGIN}/post/${encodeURIComponent(id)}`;

/**
 * A post's customer, when a customer wrote it, for the tabs other plugins add to it. Under the
 * post's own key, so a change to the post refetches it.
 */
export const postContacts = (id: string) => ({
  queryKey: [...orpc.posts.get.queryKey({ input: { id } }), 'contacts'],
  queryFn: async ({ signal }: { signal: AbortSignal }): Promise<TRecordContacts> => {
    const { post } = await client.posts.get({ id }, { signal });

    return {
      customerIds: post.authorKind === 'customer' && post.authorId ? [post.authorId] : [],
      companyIds: [],
    };
  },
});
