import { useListFilterParams, useLiveSignal } from 'erxes-ui';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { nextPage } from '~/components/list/ListTable.tsx';
import { useListEditors } from '~/components/locks/useEditLock.ts';
import { orpc, PLUGIN } from '~/orpc.ts';

const PER_PAGE = 30;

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
}

/**
 * The website's posts under the list bar (its conditions and search), newest first, a page at
 * a time as the table scrolls; only those of `type` (a post type's code) when given, only the
 * drafts waiting for review with `inReview`, and the posts in the Trash with `trashed`.
 */
export const usePosts = (websiteId: string, { type, inReview, trashed }: PostList = {}) => {
  const { filter, search } = useListFilterParams();

  const query = useInfiniteQuery(
    orpc.posts.list.infiniteOptions({
      input: (page: number) => ({
        websiteId,
        type,
        inReview,
        trashed,
        page,
        perPage: PER_PAGE,
        search,
        filter,
      }),
      initialPageParam: 1,
      getNextPageParam: nextPage(PER_PAGE),
    }),
  );

  const posts = query.data?.pages.flatMap((page) => page.posts) ?? [];
  const [first] = query.data?.pages ?? [];

  useListEditors('post', websiteId, posts, query.refetch);
  usePostsSettled(websiteId);

  return {
    posts,
    language: first?.language,
    total: first?.totalCount,
    loading: query.isPending,
    error: query.error,
    hasNextPage: query.hasNextPage,
    fetchMore: () => void query.fetchNextPage(),
  };
};
