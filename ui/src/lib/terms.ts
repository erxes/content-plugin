import { useQuery } from '@tanstack/react-query';
import { orpc } from '~/orpc.ts';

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
