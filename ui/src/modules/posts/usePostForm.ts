import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAccess } from '~/lib/access.tsx';
import {
  draftOf,
  emptyDraft,
  fieldsOf,
  type Post,
  type PostDraft,
  translatedFieldsOf,
} from '~/lib/posts.ts';
import type { Outputs } from '~/lib/types.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';

type Translation = Outputs['posts']['get']['translations'][number];

/** The draft in `language`: the post itself in the default one, else its translation's text. */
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
  };
};

/**
 * Loads a post (or starts one) and saves it in the language being edited. Each
 * language is its own form; unsaved changes wait in `stash` while another
 * language is shown, and come back when it is picked again.
 */
export const usePostForm = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { writesIn } = useAccess();
  const { postId } = useParams<{ postId: string }>();
  const { websiteId, website, loading: websiteLoading } = useWebsite();

  const types = useQuery(
    orpc.postTypes.list.queryOptions({ input: { websiteId }, select: (list) => list.data }),
  );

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

  const saved = post
    ? draftIn(post, typeCode, loaded.data?.translations ?? [], language, defaultLanguage)
    : emptyDraft(website?.defaultPostStatus);

  const create = useMutation(orpc.posts.create.mutationOptions());
  const update = useMutation(orpc.posts.update.mutationOptions());
  const isDefault = language === defaultLanguage;

  const save = async (draft: PostDraft) => {
    if (!post) {
      const created = await create.mutateAsync({ websiteId, language, ...fieldsOf(draft) });

      setStash({});
      await queryClient.invalidateQueries({ queryKey: orpc.posts.key() });
      void navigate(websitePath(websiteId, `posts/detail/${created.id}`), { replace: true });

      return;
    }

    await (isDefault
      ? update.mutateAsync({ id: post.id, ...fieldsOf(draft) })
      : update.mutateAsync({ id: post.id, language, ...translatedFieldsOf(draft) }));
    setStash(({ [language]: _saved, ...others }) => others);
    await queryClient.invalidateQueries({ queryKey: orpc.posts.key() });
  };

  return {
    websiteId,
    website,
    post,
    /** The form starts from these, so it waits for all of them. */
    loading: websiteLoading || types.isPending || (Boolean(postId) && loaded.isPending),
    notFound: Boolean(postId) && loaded.isError,
    /** The saved draft in this language, where the form starts and Discard returns. */
    saved,
    /** Unsaved changes in this language, left when another language was picked. */
    stashed: stash[language],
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
    save,
  };
};

export type PostForm = ReturnType<typeof usePostForm>;
