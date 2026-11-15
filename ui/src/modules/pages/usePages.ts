import { useInfiniteQuery } from '@tanstack/react-query';
import { useListQuery } from '~/components/list/ListBar.tsx';
import { nextPage } from '~/components/list/RecordList.tsx';
import { orpc } from '~/orpc.ts';

const PER_PAGE = 30;

/** The website's pages under the list bar, newest first, a page at a time as the table scrolls. */
export const usePages = (websiteId: string) => {
  const { filter, search, filtered } = useListQuery();
  const query = useInfiniteQuery(
    orpc.pages.list.infiniteOptions({
      input: (page: number) => ({ websiteId, page, perPage: PER_PAGE, search, filter }),
      initialPageParam: 1,
      getNextPageParam: nextPage(PER_PAGE),
    }),
  );

  return {
    pages: query.data?.pages.flatMap((page) => page.pages) ?? [],
    total: query.data?.pages[0]?.totalCount,
    filtered,
    loading: query.isPending,
    error: query.error,
    hasNextPage: query.hasNextPage,
    fetchMore: () => void query.fetchNextPage(),
  };
};
