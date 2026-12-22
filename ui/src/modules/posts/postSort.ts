import { stored, type TRecordTableSort } from 'erxes-ui';
import { useAtom } from 'jotai';
import { z } from 'zod';
import type { Inputs } from '~/lib/types.ts';

type SortField = NonNullable<Inputs['posts']['list']['sortField']>;

/** The post list's columns a header click sorts by. */
const SortColumn = z.enum(['title', 'views', 'publishedAt', 'createdAt', 'updatedAt']);

/** The post field each sortable column orders by. */
const SORT_FIELDS = {
  title: 'title',
  views: 'viewCount',
  publishedAt: 'publishedAt',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
} as const satisfies Record<z.infer<typeof SortColumn>, SortField>;

const SORTABLE_POST_COLUMNS = SortColumn.options;

/** Newest published first, as the website lists them; drafts, never published, come last. */
const DEFAULT_POST_SORT = { by: 'publishedAt', direction: 'desc' } as const;

const PostSort = z.object({ by: SortColumn, direction: z.enum(['asc', 'desc']) });

/**
 * The order this browser last picked for post lists, kept for the next visit. Null when the
 * member clicked the sort off: the list goes back to the default order.
 */
const postSortState = stored<TRecordTableSort | null>({
  key: 'erxes:content:post-sort',
  schema: PostSort.nullable(),
  initial: DEFAULT_POST_SORT,
});

/** The list query's order for a header sort; the default order when there is none. */
export const postSortInput = (
  sort: TRecordTableSort | null,
): { sortField: SortField; sortDirection: 'asc' | 'desc' } => {
  const { by, direction } = PostSort.safeParse(sort).data ?? DEFAULT_POST_SORT;

  return { sortField: SORT_FIELDS[by], sortDirection: direction };
};

/**
 * A post list's order from its headers, kept in this browser: `sort` for `usePosts`, `sorting`
 * for `ListTable`. Off for the review queue, whose drafts have no publish date to sort by.
 */
export const usePostSort = (enabled: boolean) => {
  const [sort, setSort] = useAtom(postSortState);

  if (!enabled) return { sort: undefined, sorting: undefined };

  return { sort, sorting: { sort, sortable: SORTABLE_POST_COLUMNS, onSortChange: setSort } };
};
