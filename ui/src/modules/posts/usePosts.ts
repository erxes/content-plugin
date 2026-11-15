import { useInfiniteQuery } from '@tanstack/react-query';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { nextPage } from '~/components/list/RecordList.tsx';
import { useSearchParam } from '~/components/list/ListFilter.tsx';
import { POST_STATUSES } from '~/lib/posts.ts';
import { orpc } from '~/orpc.ts';

const PER_PAGE = 30;

/** The posts list's filters, read from the address. */
const usePostFilters = () => {
  const search = useSearchParam();
  const [status] = useQueryState('status', parseAsStringLiteral(POST_STATUSES));
  const [type] = useQueryState('type');
  const [category] = useQueryState('category');
  const [tag] = useQueryState('tag');
  const [author] = useQueryState('author');
  const [featured] = useQueryState('featured', parseAsStringLiteral(['yes', 'no']));
  const [language] = useQueryState('language');

  return {
    search,
    status: status ?? undefined,
    type: type ?? undefined,
    categoryIds: category ? [category] : undefined,
    tagIds: tag ? [tag] : undefined,
    authorId: author ?? undefined,
    featured: featured ? featured === 'yes' : undefined,
    language: language ?? undefined,
  };
};

/** The website's posts under the filter bar, newest first, a page at a time as the table scrolls. */
export const usePosts = (websiteId: string) => {
  const filters = usePostFilters();
  const query = useInfiniteQuery(
    orpc.posts.list.infiniteOptions({
      input: (page: number) => ({ websiteId, page, perPage: PER_PAGE, ...filters }),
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
