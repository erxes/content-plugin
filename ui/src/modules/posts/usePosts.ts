import { useInfiniteQuery } from '@tanstack/react-query';
import { useListQuery } from '~/components/list/ListBar.tsx';
import { nextCursor } from '~/components/list/RecordList.tsx';
import { orpc } from '~/orpc.ts';

const LIMIT = 30;

/**
 * The website's posts under the list bar (its conditions and search), newest first, a keyset
 * page at a time as the table scrolls.
 */
export const usePosts = (websiteId: string) => {
  const { filter, search, filtered } = useListQuery();
  const query = useInfiniteQuery(
    orpc.posts.list.infiniteOptions({
      input: (cursor: string | undefined) => ({ websiteId, cursor, limit: LIMIT, search, filter }),
      initialPageParam: undefined,
      getNextPageParam: nextCursor,
    }),
  );
  const [first] = query.data?.pages ?? [];

  return {
    posts: query.data?.pages.flatMap((page) => page.data) ?? [],
    language: first?.language,
    total: first?.totalCount,
    capped: first?.totalCapped ?? false,
    filtered,
    loading: query.isPending,
    error: query.error,
    hasNextPage: query.hasNextPage,
    fetchMore: () => void query.fetchNextPage(),
  };
};
