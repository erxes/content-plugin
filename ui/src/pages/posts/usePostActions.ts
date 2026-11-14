import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useConfirm, useToast } from 'erxes-ui';
import { useNavigate } from 'react-router-dom';
import { useErrorToast } from '../../lib/errors.ts';
import { useT } from '../../lib/i18n.ts';
import type { Post } from '../../lib/posts.ts';
import { websitePath } from '../../lib/website.ts';
import { orpc } from '../../orpc.ts';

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
  const remove = useMutation(orpc.posts.remove.mutationOptions({ onError, onSuccess }));
  const removeMany = useMutation(orpc.posts.removeMany.mutationOptions({ onError, onSuccess }));
  const duplicate = useMutation(
    orpc.posts.duplicate.mutationOptions({
      onError,
      onSuccess: async (copy) => {
        await onSuccess();
        void navigate(websitePath(websiteId, `posts/detail/${copy.id}`));
      },
    }),
  );
  const askDelete = (message: string) =>
    confirm({
      message,
      options: {
        description: t('Its translations go too. This cannot be undone.'),
        okLabel: t('Delete'),
        variants: { ok: 'destructive' },
      },
    });

  return {
    toggleFeatured: (post: Post) => featured.mutate({ id: post.id }),
    setStatus: (post: Post, next: Post['status']) => status.mutate({ id: post.id, status: next }),
    duplicate: (post: Post) => duplicate.mutate({ id: post.id }),
    remove: (post: Post, after?: () => void) =>
      void askDelete(t('Delete “{{name}}”?', { name: post.title })).then(() =>
        remove.mutate({ id: post.id }, { onSuccess: after }),
      ),
    removeMany: (ids: string[], after: () => void) =>
      void askDelete(t('Delete {{total}} posts?', { total: ids.length })).then(() =>
        removeMany.mutate(
          { ids },
          {
            onSuccess: ({ deletedCount }) => {
              toast({ title: t('Deleted {{total}} posts', { total: deletedCount }) });
              after();
            },
          },
        ),
      ),
  };
};
