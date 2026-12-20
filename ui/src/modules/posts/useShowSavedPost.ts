import { type InfiniteData, useQuery, useQueryClient } from '@tanstack/react-query';
import { pagesWithSaved, pageWithSaved } from '~/lib/savedPost.ts';
import type { Outputs } from '~/lib/types.ts';
import { orpc } from '~/orpc.ts';

type PostList = Outputs['posts']['list'];

/**
 * Puts a saved post into the website's posts lists already loaded. A big website's list
 * refetches each page it had loaded one after another, a second or more each, so without this
 * the old row stays on screen that long. Call it before invalidating the lists: writing a
 * list's data clears its invalidation. A save in another language than the website's returns
 * the post without that language's text, so its lists wait for their refetch.
 */
export const useShowSavedPost = (websiteId: string) => {
  const queryClient = useQueryClient();
  const website = useQuery(orpc.websites.get.queryOptions({ input: { id: websiteId } }));

  return (saved: Outputs['posts']['update'], language?: string) => {
    const defaultLanguage = website.data?.language;

    if (!defaultLanguage || (language && language !== defaultLanguage)) return;

    queryClient.setQueriesData<PostList>(
      { queryKey: orpc.posts.list.key({ type: 'query' }) },
      (page) => page && pageWithSaved(page, saved, defaultLanguage),
    );
    queryClient.setQueriesData<InfiniteData<PostList>>(
      { queryKey: orpc.posts.list.key({ type: 'infinite' }) },
      (data) => data && pagesWithSaved(data, saved, defaultLanguage),
    );
  };
};
