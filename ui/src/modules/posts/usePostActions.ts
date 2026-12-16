import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useConfirm, useToast } from 'erxes-ui';
import { useNavigate } from 'react-router-dom';
import { useErrorToast } from '~/lib/errors.ts';
import { useT } from '~/i18n/i18n.ts';
import type { Post } from '~/lib/posts.ts';
import { POST_TYPE } from '~/lib/records.ts';
import { useRemoveOptions } from '~/lib/useCrud.ts';
import { websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';

/** Row and bulk actions on posts; each refreshes the lists. */
export const usePostActions = (websiteId: string) => {
  const t = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { confirm } = useConfirm();
  const { toast } = useToast();
  const onError = useErrorToast();
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: orpc.posts.key() });
  const featured = useMutation(orpc.posts.toggleFeatured.mutationOptions({ onError, onSuccess }));
  const status = useMutation(orpc.posts.setStatus.mutationOptions({ onError, onSuccess }));
  const terms = useMutation(orpc.posts.changeTerms.mutationOptions({ onError, onSuccess }));

  const removeMany = useMutation(
    orpc.posts.removeMany.mutationOptions(useRemoveOptions(orpc.posts.key(), POST_TYPE)),
  );

  const duplicate = useMutation(
    orpc.posts.duplicate.mutationOptions({
      onError,
      onSuccess: async (copy) => {
        await onSuccess();
        void navigate(websitePath(websiteId, `posts/detail/${copy.id}`));
      },
    }),
  );

  const remove = async (ids: string[], message: string, after?: () => void) => {
    await confirm({
      message,
      options: {
        description: t('Its translations go too. This cannot be undone.'),
        okLabel: t('Delete'),
        variants: { ok: 'destructive' },
      },
    });

    removeMany.mutate(
      { ids },
      {
        onSuccess: ({ deletedCount }) => {
          toast({ title: t('Deleted {{total}} posts', { total: deletedCount }) });
          after?.();
        },
      },
    );
  };

  return {
    toggleFeatured: (post: Post) => featured.mutate({ id: post.id }),
    setStatus: (ids: string[], next: Post['status']) => status.mutateAsync({ ids, status: next }),
    /** Adds categories and tags to the posts and takes others off. */
    changeTerms: (input: Parameters<typeof terms.mutate>[0]) => terms.mutate(input),
    duplicate: (post: Post) => duplicate.mutate({ id: post.id }),
    remove: (post: Post, after?: () => void) =>
      void remove([post.id], t('Delete “{{name}}”?', { name: post.title }), after),
    removeMany: (ids: string[]) => remove(ids, t('Delete {{total}} posts?', { total: ids.length })),
  };
};
