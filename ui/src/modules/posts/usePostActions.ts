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
  const removed = useRemoveOptions(orpc.posts.key(), POST_TYPE);
  const removeMany = useMutation(orpc.posts.removeMany.mutationOptions(removed));
  const restore = useMutation(orpc.posts.restore.mutationOptions({ onError, onSuccess }));
  const purge = useMutation(orpc.posts.purge.mutationOptions(removed));

  const duplicate = useMutation(
    orpc.posts.duplicate.mutationOptions({
      onError,
      onSuccess: async (copy) => {
        await onSuccess();
        void navigate(websitePath(websiteId, `posts/detail/${copy.id}`));
      },
    }),
  );

  // The Trash gives a post back for 30 days, so moving one there asks nothing.
  const trash = (ids: string[], after?: () => void) =>
    removeMany.mutate(
      { ids },
      {
        onSuccess: ({ deletedCount }) => {
          toast({ title: t('Moved {{total}} posts to the trash', { total: deletedCount }) });
          after?.();
        },
      },
    );

  const deleteForever = async (ids: string[], message: string) => {
    await confirm({
      message,
      options: {
        description: t('Their translations go too. This cannot be undone.'),
        okLabel: t('Delete forever'),
        variants: { ok: 'destructive' },
      },
    });

    purge.mutate(
      { ids },
      {
        onSuccess: ({ deletedCount }) =>
          toast({ title: t('Deleted {{total}} posts forever', { total: deletedCount }) }),
      },
    );
  };

  const restoreAll = async (ids: string[]) =>
    restore.mutate(
      { ids },
      {
        onSuccess: (restored) =>
          toast({ title: t('Restored {{total}} posts', { total: restored.ids.length }) }),
      },
    );

  return {
    toggleFeatured: (post: Post) => featured.mutate({ id: post.id }),
    setStatus: (ids: string[], next: Post['status']) => status.mutateAsync({ ids, status: next }),
    duplicate: (post: Post) => duplicate.mutate({ id: post.id }),
    trash: (post: Post, after?: () => void) => trash([post.id], after),
    trashMany: async (ids: string[]) => trash(ids),
    restore: restoreAll,
    deleteForever: (post: Post) =>
      void deleteForever([post.id], t('Delete “{{name}}” forever?', { name: post.title })),
    deleteManyForever: (ids: string[]) =>
      deleteForever(ids, t('Delete {{total}} posts forever?', { total: ids.length })),
  };
};
