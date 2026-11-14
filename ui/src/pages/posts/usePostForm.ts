import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from 'erxes-ui';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAccess } from '../../lib/access.tsx';
import { useErrorToast } from '../../lib/errors.ts';
import { useT } from '../../lib/i18n.ts';
import {
  draftOf,
  emptyDraft,
  fieldsOf,
  type Post,
  type PostDraft,
  translatedFieldsOf,
} from '../../lib/posts.ts';
import type { Outputs } from '../../lib/types.ts';
import { useWebsite, websitePath } from '../../lib/website.ts';
import { orpc } from '../../orpc.ts';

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

/** Loads a post (or starts one) and saves it in the language being edited. */
export const usePostForm = () => {
  const t = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const onError = useErrorToast();
  const { writesIn } = useAccess();
  const { postId } = useParams<{ postId: string }>();
  const { websiteId, website } = useWebsite();
  const types = useQuery(orpc.postTypes.list.queryOptions({ input: { websiteId } }));
  const loaded = useQuery({
    ...orpc.posts.get.queryOptions({ input: { id: postId ?? '' } }),
    enabled: Boolean(postId),
  });
  const defaultLanguage = website?.language ?? '';
  const languages = (website?.languages ?? []).filter(writesIn);
  const [chosen, setChosen] = useState<string>();
  const language =
    chosen ?? (languages.includes(defaultLanguage) ? defaultLanguage : languages[0]) ?? '';
  const [edits, setEdits] = useState<Record<string, PostDraft>>({});
  const post = loaded.data?.post;
  const typeCode = types.data?.find((type) => type.id === post?.type)?.code ?? 'post';
  const draft =
    edits[language] ??
    (post
      ? draftIn(post, typeCode, loaded.data?.translations ?? [], language, defaultLanguage)
      : emptyDraft(website?.defaultPostStatus));
  const setDraft = (next: PostDraft) => setEdits({ ...edits, [language]: next });
  const done = async () => {
    setEdits({});
    await queryClient.invalidateQueries({ queryKey: orpc.posts.key() });
    toast({ title: t('Saved') });
  };
  const create = useMutation(
    orpc.posts.create.mutationOptions({
      onError,
      onSuccess: async (created) => {
        await done();
        void navigate(websitePath(websiteId, `posts/detail/${created.id}`), { replace: true });
      },
    }),
  );
  const update = useMutation(orpc.posts.update.mutationOptions({ onError, onSuccess: done }));
  const isDefault = language === defaultLanguage;
  const save = () => {
    if (!post) return create.mutate({ websiteId, language, ...fieldsOf(draft) });
    if (isDefault) return update.mutate({ id: post.id, ...fieldsOf(draft) });

    return update.mutate({ id: post.id, language, ...translatedFieldsOf(draft) });
  };

  return {
    websiteId,
    website,
    post,
    loading: Boolean(postId) && loaded.isPending,
    notFound: Boolean(postId) && loaded.isError,
    draft,
    setDraft,
    dirty: Boolean(edits[language]),
    language,
    languages,
    setLanguage: setChosen,
    /** Fields other than the text belong to the post, so they change in the default language. */
    isDefault: isDefault || !post,
    save,
    saving: create.isPending || update.isPending,
  };
};

export type PostForm = ReturnType<typeof usePostForm>;
