import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLiveSignal, useToast } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import type { Outputs } from '~/lib/types.ts';
import { useCrud } from '~/lib/useCrud.ts';
import { orpc, PLUGIN } from '~/orpc.ts';

export type CommentRow = Outputs['comments']['list']['comments'][number];

/**
 * How many of the website's comments wait for a moderator, kept current as visitors write
 * (`comments.<website>`), along with an open comments list.
 */
export const useWaitingComments = (websiteId: string) => {
  const queryClient = useQueryClient();
  const query = useQuery(orpc.comments.pending.queryOptions({ input: { websiteId } }));

  useLiveSignal(PLUGIN, `comments.${websiteId}`, () => {
    void queryClient.invalidateQueries({ queryKey: orpc.comments.key() });
  });

  return query.data?.count ?? 0;
};

/** Approving, answering and deleting comments, for a row's menu, its dialog and the selection. */
export const useCommentActions = () => {
  const t = useT();
  const { toast } = useToast();
  const crud = useCrud(orpc.comments.key());
  const setStatus = useMutation(orpc.comments.setStatus.mutationOptions(crud));
  const removeMany = useMutation(orpc.comments.remove.mutationOptions(crud));

  const reply = useMutation(
    orpc.comments.reply.mutationOptions({
      onError: crud.onError,
      onSuccess: () => {
        toast({ title: t('Reply added') });

        return crud.onSuccess();
      },
    }),
  );

  return {
    reply,
    setStatus: (ids: string[], status: CommentRow['status']) =>
      setStatus.mutateAsync({ ids, status }),
    /** Asks first: a comment has no Trash, and its replies go with it. */
    remove: async (ids: string[], name: string) => {
      await crud.confirmDelete(name, 'The replies to it are deleted too. This cannot be undone.');
      await removeMany.mutateAsync({ ids });
    },
  };
};
