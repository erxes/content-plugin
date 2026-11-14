import { useQuery } from '@tanstack/react-query';
import { orpc } from '../orpc.ts';

/** A website's post types, categories and tags, for pickers and labels. */
export const useTerms = (websiteId: string) => {
  const types = useQuery(orpc.postTypes.list.queryOptions({ input: { websiteId } }));
  const categories = useQuery(
    orpc.categories.list.queryOptions({ input: { websiteId, perPage: 1000 } }),
  );
  const tags = useQuery(orpc.tags.list.queryOptions({ input: { websiteId, perPage: 1000 } }));

  return {
    types: types.data ?? [],
    categories: categories.data?.categories ?? [],
    tags: tags.data?.tags ?? [],
  };
};
