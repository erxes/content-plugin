import { useInfiniteQuery } from '@tanstack/react-query';
import { useListQuery } from '~/components/list/ListBar.tsx';
import { nextPage } from '~/components/list/RecordList.tsx';
import { orpc } from '~/orpc.ts';

const PER_PAGE = 30;

/**
 * The website's posts under the list bar (its conditions and search), newest first, a page at
 * a time as the table scrolls.
 */
export const usePosts = (websiteId: string) => {
  const { filter, search, filtered } = useListQuery();
  const query = useInfiniteQuery(
    orpc.posts.list.infiniteOptions({
      input: (page: number) => ({ websiteId, page, perPage: PER_PAGE, search, filter }),
      initialPageParam: 1,
      getNextPageParam: nextPage(PER_PAGE),
    }),
  );
  const [first] = query.data?.pages ?? [];

  return {
    posts: query.data?.pages.flatMap((page) => page.posts) ?? [],
    language: first?.language,
    total: first?.totalCount,
    filtered,
    loading: query.isPending,
    error: query.error,
    hasNextPage: query.hasNextPage,
    fetchMore: () => void query.fetchNextPage(),
  };
};
