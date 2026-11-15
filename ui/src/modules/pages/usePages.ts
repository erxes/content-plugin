import { useInfiniteQuery } from '@tanstack/react-query';
import { useQueryState } from 'nuqs';
import { useSearchParam } from '~/components/list/ListFilter.tsx';
import { nextPage } from '~/components/list/RecordList.tsx';
import { orpc } from '~/orpc.ts';

const PER_PAGE = 30;

/** The website's pages under the filter bar, newest first, a page at a time as the table scrolls. */
export const usePages = (websiteId: string) => {
  const search = useSearchParam();
  const [language] = useQueryState('language');
  const query = useInfiniteQuery(
    orpc.pages.list.infiniteOptions({
      input: (page: number) => ({
        websiteId,
        page,
        perPage: PER_PAGE,
        search,
        language: language ?? undefined,
      }),
      initialPageParam: 1,
      getNextPageParam: nextPage(PER_PAGE),
    }),
  );

  return {
    pages: query.data?.pages.flatMap((page) => page.pages) ?? [],
    total: query.data?.pages[0]?.totalCount,
    loading: query.isPending,
    error: query.error,
    hasNextPage: query.hasNextPage,
    fetchMore: () => void query.fetchNextPage(),
  };
};
