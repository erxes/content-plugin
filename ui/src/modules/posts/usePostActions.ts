import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useConfirm, useToast } from 'erxes-ui';
import { useNavigate } from 'react-router-dom';
import { useErrorToast } from '~/lib/errors.ts';
import { useT } from '~/i18n/i18n.ts';
import type { Post } from '~/lib/posts.ts';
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
  const notify = useMutation(
    orpc.posts.notify.mutationOptions({
      onError,
      onSuccess: ({ created, skipped }) =>
        toast({
          title: created
            ? t('Sent to {{total}} customers', { total: created })
            : t('No customers to send to'),
          description: skipped ? t('{{total}} already had it', { total: skipped }) : undefined,
        }),
    }),
  );

  /** Asks, then sends the post to customers' inboxes. */
  const sendToCustomers = (post: Post) =>
    void confirm({
      message: t('Send “{{name}}” to customers?', { name: post.title }),
      options: {
        description: t('Every customer who signs in to your sites gets it in their inbox, once.'),
        okLabel: t('Send'),
      },
    }).then(() => notify.mutate({ id: post.id }));

  const remove = async (ids: string[], message: string) => {
    await confirm({
      message,
      options: {
        description: t('Its translations go too. This cannot be undone.'),
        okLabel: t('Delete'),
        variants: { ok: 'destructive' },
      },
    });

    const { deletedCount } = await removeMany.mutateAsync({ ids });

    toast({ title: t('Deleted {{total}} posts', { total: deletedCount }) });
  };

  return {
    toggleFeatured: (post: Post) => featured.mutate({ id: post.id }),
    setStatus: (ids: string[], next: Post['status']) => status.mutateAsync({ ids, status: next }),
    duplicate: (post: Post) => duplicate.mutate({ id: post.id }),
    notify: sendToCustomers,
    remove: (post: Post, after?: () => void) =>
      void remove([post.id], t('Delete “{{name}}”?', { name: post.title })).then(after),
    removeMany: (ids: string[]) => remove(ids, t('Delete {{total}} posts?', { total: ids.length })),
  };
};
