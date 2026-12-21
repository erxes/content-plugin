import { useQuery } from '@tanstack/react-query';
import { orpc } from '~/orpc.ts';

/**
 * Whether the member may work on plain posts on the website: not when it limits them to other post
 * types. `useTerms` and `postTypes.list` already hold only the website's own types they may use.
 */
export const usePlainPosts = (websiteId: string) => {
  const mine = useQuery(orpc.postTypeAccess.mine.queryOptions({ input: { websiteId } }));

  return { allowed: mine.data?.typeIds?.includes('post') ?? true, loading: mine.isPending };
};

/**
 * A website's post types and categories, whole lists both, for pickers and labels. Tags can
 * number thousands: pick them with `TermPicker`.
 */
export const useTerms = (websiteId: string) => {
  const types = useQuery(orpc.postTypes.list.queryOptions({ input: { websiteId } }));

  const categories = useQuery(
    orpc.categories.list.queryOptions({ input: { websiteId, perPage: 1000 } }),
  );

  return { types: types.data ?? [], categories: categories.data?.categories ?? [] };
};
