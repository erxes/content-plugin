import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { memberQueries } from '@erxes/core-contract/client';
import { memberName, useLiveSignal, useMembersById } from 'erxes-ui';
import { orpc, PLUGIN } from '~/orpc.ts';

/**
 * How many of the website's posts wait for review, kept current as writers ask and editors
 * decide (`post-reviews.<website>`), along with any open post list.
 */
export const useReviewCount = (websiteId: string) => {
  const queryClient = useQueryClient();
  const query = useQuery(orpc.reviews.count.queryOptions({ input: { websiteId } }));

  useLiveSignal(PLUGIN, `post-reviews.${websiteId}`, () => {
    void queryClient.invalidateQueries({ queryKey: orpc.reviews.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.posts.list.key() });
  });

  return query.data?.count ?? 0;
};

/** Asking for a review, taking it back, taking it on and sending it back; each refreshes the post. */
export const useReviewActions = () => {
  const queryClient = useQueryClient();

  const onSuccess = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: orpc.posts.key() }),
      queryClient.invalidateQueries({ queryKey: orpc.reviews.key() }),
    ]);

  return {
    request: useMutation(orpc.reviews.request.mutationOptions({ onSuccess })),
    withdraw: useMutation(orpc.reviews.withdraw.mutationOptions({ onSuccess })),
    accept: useMutation(orpc.reviews.accept.mutationOptions({ onSuccess })),
    sendBack: useMutation(orpc.reviews.sendBack.mutationOptions({ onSuccess })),
  };
};

/** The members a writer may send the website's drafts of a post type (its code) to, by name. */
export const useEditors = (websiteId: string, type: string) => {
  const ids = useQuery(orpc.reviews.editors.queryOptions({ input: { websiteId, type } })).data
    ?.userIds;

  const members = useMembersById(ids ?? [], memberQueries);

  return (ids ?? []).flatMap((id) => {
    const member = members.get(id);

    return member ? [{ value: id, label: memberName(member) }] : [];
  });
};
