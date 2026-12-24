import { type TRecordTableSort, useListFilterParams, useLiveSignal } from 'erxes-ui';
import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useListLanguage } from '~/components/list/LanguagePicker.tsx';
import { usePageParam } from '~/components/list/ListPager.tsx';
import { nextPage } from '~/components/list/ListTable.tsx';
import { useListEditors } from '~/components/locks/useEditLock.ts';
import { orpc, PLUGIN } from '~/orpc.ts';
import { postSortInput } from './postSort.ts';

/** Posts loaded at a time as the table scrolls. */
const PER_SCROLL = 30;

/**
 * Refreshes the website's posts when scheduled ones go live or published ones are archived at
 * their time (`posts.<website>`), so an open list shows the new status.
 */
const usePostsSettled = (websiteId: string) => {
  const queryClient = useQueryClient();

  useLiveSignal(PLUGIN, `posts.${websiteId}`, () => {
    void queryClient.invalidateQueries({ queryKey: orpc.posts.key() });
  });
};

/** Which posts a list shows: a post type's (its code), the review queue's, or the Trash's. */
interface PostList {
  type?: string;
  inReview?: boolean;
  trashed?: boolean;
  /** How the list loads: more as the table scrolls, or a page at a time (the website's setting). */
  paging?: 'scroll' | 'pages';
  /** Posts on a page, when it loads a page at a time (the website's setting). */
  pageSize?: number;
  /** The order a header click picked; without it, the list's own (newest created first). */
  sort?: TRecordTableSort | null;
}

/**
 * The website's posts under the list bar (its conditions and search), in `sort`'s order or newest
 * created first; only those of
 * `type` (a post type's code) when given, only the drafts waiting for review with `inReview`, and
 * the posts in the Trash with `trashed`. They load a page at a time as the table scrolls, or, with
 * `paging: 'pages'`, one page at a time, its number in the address (`pager`).
 */
export const usePosts = (
  websiteId: string,
  { type, inReview, trashed, paging = 'scroll', pageSize = PER_SCROLL, sort }: PostList = {},
) => {
  const { filter, search } = useListFilterParams();
  const { language } = useListLanguage();
  const paged = paging === 'pages';
  const order = sort === undefined ? {} : postSortInput(sort);
  // Another filter, search or order starts again at the first page.
  const { page, setPage } = usePageParam(JSON.stringify([filter, search, order, language]));
  const perPage = paged ? pageSize : PER_SCROLL;

  const input = {
    websiteId,
    type,
    inReview,
    trashed,
    perPage,
    search,
    filter,
    language,
    ...order,
  };

  const scrolled = useInfiniteQuery({
    ...orpc.posts.list.infiniteOptions({
      input: (at: number) => ({ ...input, page: at }),
      initialPageParam: 1,
      getNextPageParam: nextPage(PER_SCROLL),
    }),
    enabled: !paged,
  });

  const onePage = useQuery({
    ...orpc.posts.list.queryOptions({ input: { ...input, page } }),
    enabled: paged,
    // The page shown stays until the next one comes, so the table doesn't flash empty.
    placeholderData: keepPreviousData,
  });

  const loaded = paged ? [onePage.data] : (scrolled.data?.pages ?? []);
  const posts = loaded.flatMap((result) => result?.posts ?? []);
  const [first] = loaded;

  useListEditors('post', websiteId, posts, paged ? onePage.refetch : scrolled.refetch);
  usePostsSettled(websiteId);

  return {
    posts,
    language: first?.language,
    total: first?.totalCount,
    loading: paged ? onePage.isPending : scrolled.isPending,
    error: paged ? onePage.error : scrolled.error,
    hasNextPage: !paged && scrolled.hasNextPage,
    fetchMore: () => void scrolled.fetchNextPage(),
    pager: paged ? { page, perPage, onPage: setPage } : undefined,
  };
};
