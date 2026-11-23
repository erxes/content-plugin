import { useListFilterParams } from 'erxes-ui';
import { useInfiniteQuery } from '@tanstack/react-query';
import { nextPage } from '~/components/list/ListTable.tsx';
import { orpc } from '~/orpc.ts';

const PER_PAGE = 30;

/**
 * The website's posts under the list bar (its conditions and search), newest first, a page at
 * a time as the table scrolls; only those of `type` (a post type's code) when given.
 */
export const usePosts = (websiteId: string, type?: string) => {
  const { filter, search } = useListFilterParams();

  const query = useInfiniteQuery(
    orpc.posts.list.infiniteOptions({
      input: (page: number) => ({ websiteId, type, page, perPage: PER_PAGE, search, filter }),
      initialPageParam: 1,
      getNextPageParam: nextPage(PER_PAGE),
    }),
  );

  const [first] = query.data?.pages ?? [];

  return {
    posts: query.data?.pages.flatMap((page) => page.posts) ?? [],
    language: first?.language,
    total: first?.totalCount,
    loading: query.isPending,
    error: query.error,
    hasNextPage: query.hasNextPage,
    fetchMore: () => void query.fetchNextPage(),
  };
};
