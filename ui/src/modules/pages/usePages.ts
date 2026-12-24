import { useListFilterParams } from 'erxes-ui';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useListLanguage } from '~/components/list/LanguagePicker.tsx';
import { nextPage } from '~/components/list/ListTable.tsx';
import { useListEditors } from '~/components/locks/useEditLock.ts';
import { orpc } from '~/orpc.ts';

const PER_PAGE = 30;

/** The website's pages under the list bar, newest first, a page at a time as the table scrolls. */
export const usePages = (websiteId: string) => {
  const { filter, search } = useListFilterParams();
  const { language } = useListLanguage();

  const query = useInfiniteQuery(
    orpc.pages.list.infiniteOptions({
      input: (page: number) => ({ websiteId, page, perPage: PER_PAGE, search, filter, language }),
      initialPageParam: 1,
      getNextPageParam: nextPage(PER_PAGE),
    }),
  );

  const pages = query.data?.pages.flatMap((page) => page.pages) ?? [];

  useListEditors('page', websiteId, pages, query.refetch);

  return {
    pages,
    total: query.data?.pages[0]?.totalCount,
    language: query.data?.pages[0]?.language,
    loading: query.isPending,
    error: query.error,
    hasNextPage: query.hasNextPage,
    fetchMore: () => void query.fetchNextPage(),
  };
};
