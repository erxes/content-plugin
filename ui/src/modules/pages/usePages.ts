import { useInfiniteQuery } from '@tanstack/react-query';
import { useListQuery } from '~/components/list/ListBar.tsx';
import { nextCursor } from '~/components/list/RecordList.tsx';
import { orpc } from '~/orpc.ts';

const LIMIT = 30;

/**
 * The website's pages under the list bar, newest first, a keyset page at a time as the table
 * scrolls.
 */
export const usePages = (websiteId: string) => {
  const { filter, search, filtered } = useListQuery();
  const query = useInfiniteQuery(
    orpc.pages.list.infiniteOptions({
      input: (cursor: string | undefined) => ({ websiteId, cursor, limit: LIMIT, search, filter }),
      initialPageParam: undefined,
      getNextPageParam: nextCursor,
    }),
  );
  const [first] = query.data?.pages ?? [];

  return {
    pages: query.data?.pages.flatMap((page) => page.data) ?? [],
    total: first?.totalCount,
    capped: first?.totalCapped ?? false,
    filtered,
    loading: query.isPending,
    error: query.error,
    hasNextPage: query.hasNextPage,
    fetchMore: () => void query.fetchNextPage(),
  };
};
