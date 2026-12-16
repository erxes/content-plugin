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

/** Moving posts to the Trash, restoring them and deleting them forever, each with its toast. */
const usePostTrash = () => {
  const t = useT();
  const queryClient = useQueryClient();
  const { confirm } = useConfirm();
  const { toast } = useToast();
  const onError = useErrorToast();
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: orpc.posts.key() });
  const removed = useRemoveOptions(orpc.posts.key(), POST_TYPE);
  const removeMany = useMutation(orpc.posts.removeMany.mutationOptions(removed));
  const restore = useMutation(orpc.posts.restore.mutationOptions({ onError, onSuccess }));
  const purge = useMutation(orpc.posts.purge.mutationOptions(removed));

  /** Says what happened to one post, or to `total` of them; `one` and `many` are English. */
  const tell = (total: number, one: string, many: string) =>
    toast({ title: total === 1 ? t(one) : t(many, { total }) });

  return {
    // The Trash gives a post back for 30 days, so moving one there asks nothing.
    trash: (ids: string[], after?: () => void) =>
      removeMany.mutate(
        { ids },
        {
          onSuccess: ({ deletedCount }) => {
            tell(deletedCount, 'Moved the post to the trash', 'Moved {{total}} posts to the trash');
            after?.();
          },
        },
      ),
    deleteForever: async (ids: string[], message: string) => {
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
            tell(deletedCount, 'Deleted the post forever', 'Deleted {{total}} posts forever'),
        },
      );
    },
    restore: async (ids: string[]) =>
      restore.mutate(
        { ids },
        {
          onSuccess: (restored) =>
            tell(restored.ids.length, 'Restored the post', 'Restored {{total}} posts'),
        },
      ),
  };
};

/** Row and bulk actions on posts; each refreshes the lists. */
export const usePostActions = (websiteId: string) => {
  const t = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const trash = usePostTrash();

  const onError = useErrorToast();
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: orpc.posts.key() });
  const featured = useMutation(orpc.posts.toggleFeatured.mutationOptions({ onError, onSuccess }));
  const status = useMutation(orpc.posts.setStatus.mutationOptions({ onError, onSuccess }));
  const terms = useMutation(orpc.posts.changeTerms.mutationOptions({ onError, onSuccess }));

  const duplicate = useMutation(
    orpc.posts.duplicate.mutationOptions({
      onError,
      onSuccess: async (copy) => {
        await onSuccess();
        void navigate(websitePath(websiteId, `posts/detail/${copy.id}`));
      },
    }),
  );

  return {
    toggleFeatured: (post: Post) => featured.mutate({ id: post.id }),
    setStatus: (ids: string[], next: Post['status']) => status.mutateAsync({ ids, status: next }),
    /** Adds categories and tags to the posts and takes others off. */
    changeTerms: (input: Parameters<typeof terms.mutate>[0]) => terms.mutate(input),
    duplicate: (post: Post) => duplicate.mutate({ id: post.id }),
    trash: (post: Post, after?: () => void) => trash.trash([post.id], after),
    trashMany: async (ids: string[]) => trash.trash(ids),
    restore: trash.restore,
    deleteForever: (post: Post) =>
      void trash.deleteForever([post.id], t('Delete “{{name}}” forever?', { name: post.title })),
    deleteManyForever: (ids: string[]) =>
      trash.deleteForever(ids, t('Delete {{total}} posts forever?', { total: ids.length })),
  };
};
