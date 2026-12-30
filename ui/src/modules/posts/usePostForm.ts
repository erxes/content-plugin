import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { datelineHtml } from '~/lib/dateline.ts';
import { useAccess } from '~/lib/access.tsx';
import { languageValues } from '~/lib/customFields.ts';
import {
  draftOf,
  emptyDraft,
  fieldsOf,
  type Post,
  type PostDraft,
  translatedFieldsOf,
} from '~/lib/posts.ts';
import type { Outputs, Website } from '~/lib/types.ts';
import { isNewsroom, useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { usePostCustomFields } from './usePostCustomFields.ts';
import { usePostLists } from './usePostLists.ts';
import { useShowSavedPost } from './useShowSavedPost.ts';

export type Translation = Outputs['posts']['get']['translations'][number];

/**
 * The draft in `language`: the post itself in the default one, else its translation's text and
 * custom values (a copy of the default's until the language has its own).
 */
const draftIn = (
  post: Post,
  typeCode: string,
  translations: Translation[],
  language: string,
  defaultLanguage: string,
): PostDraft => {
  const base = draftOf(post, typeCode);

  if (language === defaultLanguage) return base;

  const translation = translations.find((row) => row.language === language);

  return {
    ...base,
    title: translation?.title ?? '',
    content: translation?.content ?? '',
    excerpt: translation?.excerpt ?? '',
    slug: translation?.slug ?? '',
    seoTitle: translation?.seoTitle ?? '',
    seoDescription: translation?.seoDescription ?? '',
    custom: languageValues(translation?.customFieldsData ?? [], post.customFieldsData),
  };
};

/**
 * Loads a post (or starts one) and saves it in the language being edited. Each
 * language is its own form; unsaved changes wait in `stash` while another
 * language is shown, and come back when it is picked again.
 */
/**
 * After a post saves: the lists already loaded show it at once, then they and its history load
 * again, and the editor goes back to the list of its type, or, staying, to a new post's own page.
 * Another language's unsaved changes keep the editor open, since leaving would lose them.
 */
const useAfterSave = (websiteId: string, lists: ReturnType<typeof usePostLists>) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const showSaved = useShowSavedPost(websiteId);

  return async (
    type: string,
    saved: Outputs['posts']['update'],
    { isNew, stay, unsaved, language }: AfterSave,
  ) => {
    const { id } = saved;

    if (!isNew) showSaved(saved, language);

    void queryClient.invalidateQueries({ queryKey: orpc.revisions.key() });
    await queryClient.invalidateQueries({ queryKey: orpc.posts.key() });

    if (stay && isNew) {
      void navigate(websitePath(websiteId, `posts/detail/${id}`), { replace: true });
    } else if (!stay && Object.keys(unsaved).length === 0) {
      void navigate(websitePath(websiteId, lists.listOf(type).path));
    }
  };
};

/**
 * A new post's draft: live from the start for a writer who publishes without approving, as the API
 * does, else the website's default status; the list's type; and the website's dateline, today in
 * the language written.
 */
const useNewDraft = (website: Website | undefined, language: string, startType: string) => {
  const { can, userId } = useAccess();

  const status =
    can('post.publish') && !can('post.approve') ? 'published' : website?.defaultPostStatus;

  return {
    ...emptyDraft(status, userId),
    type: startType,
    // The dateline is a newsroom's: a company's website starts its posts empty.
    content: datelineHtml(isNewsroom(website) ? (website?.postDateline ?? '') : '', language),
  };
};

type AfterSave = {
  isNew: boolean;
  stay: boolean;
  unsaved: Record<string, unknown>;
  /** The language saved in. */
  language: string;
};

export const usePostForm = () => {
  const { writesIn, loading: accessLoading } = useAccess();
  const { postId } = useParams<{ postId: string }>();
  const { websiteId, website, loading: websiteLoading } = useWebsite();
  const types = useQuery(orpc.postTypes.list.queryOptions({ input: { websiteId } }));
  const lists = usePostLists(websiteId);
  const [search] = useSearchParams();

  const loaded = useQuery({
    ...orpc.posts.get.queryOptions({ input: { id: postId ?? '' } }),
    enabled: Boolean(postId),
  });

  const defaultLanguage = website?.language ?? '';
  const languages = (website?.languages ?? []).filter(writesIn);
  const [chosen, setChosen] = useState<string>();

  const language =
    chosen ?? (languages.includes(defaultLanguage) ? defaultLanguage : languages[0]) ?? '';

  const [stash, setStash] = useState<Record<string, PostDraft>>({});
  const post = loaded.data?.post;
  const typeCode = types.data?.find((type) => type.id === post?.type)?.code ?? 'post';

  const newDraft = useNewDraft(website, language, lists.startType(search.get('type')));

  const saved = post
    ? draftIn(post, typeCode, loaded.data?.translations ?? [], language, defaultLanguage)
    : newDraft;

  const create = useMutation(orpc.posts.create.mutationOptions());
  const update = useMutation(orpc.posts.update.mutationOptions());
  const isDefault = language === defaultLanguage;

  const custom = usePostCustomFields({
    websiteId,
    types: types.data ?? [],
    post,
    isDefault,
    saved: saved.custom,
    translation: loaded.data?.translations.find((row) => row.language === language),
  });

  const afterSave = useAfterSave(websiteId, lists);

  /** Saves this language, then leaves for the list unless it `stay`s (`useAfterSave`). */
  const save = async (draft: PostDraft, stay = false) => {
    const changes = {
      ...(isDefault || !post ? fieldsOf(draft, saved) : { language, ...translatedFieldsOf(draft) }),
      ...custom.dataOf(draft),
    };

    const written = await (post
      ? update.mutateAsync({ id: post.id, ...changes })
      : create.mutateAsync({ websiteId, language, ...changes }));

    // A new post saves in one language, so no other language waits.
    const { [language]: _saved, ...unsaved } = post ? stash : {};

    setStash(unsaved);
    await afterSave(draft.type, written, { isNew: !post, stay, unsaved, language });

    return written;
  };

  return {
    websiteId,
    website,
    post,
    /** Where the website shows the post while it is published. */
    publicUrl: loaded.data?.publicUrl ?? null,
    /** The form starts from these, so it waits for all of them. */
    loading:
      websiteLoading ||
      accessLoading ||
      types.isPending ||
      lists.loading ||
      custom.loading ||
      (Boolean(postId) && loaded.isPending),
    notFound: Boolean(postId) && loaded.isError,
    /** The saved draft in this language, where the form starts and Discard returns. */
    saved,
    /** Unsaved changes in this language, left when another language was picked. */
    stashed: stash[language],
    /** Some language keeps unsaved changes, so leaving the editor loses them. */
    hasStash: Object.keys(stash).length > 0,
    language,
    languages,
    /** Shows another language, keeping this one's unsaved `changes`. */
    setLanguage: (next: string, changes?: PostDraft) => {
      setStash(({ [language]: _left, ...others }) =>
        changes ? { ...others, [language]: changes } : others,
      );
      setChosen(next);
    },
    /** Fields other than the text belong to the post, so they change in the default language. */
    isDefault: isDefault || !post,
    /** The field groups that show on the post as the draft has it. */
    customGroupsFor: custom.groupsFor,
    /** The list the post belongs in: all posts, or its type's own. */
    list: lists.listOf(saved.type),
    save,
  };
};

export type PostForm = ReturnType<typeof usePostForm>;
