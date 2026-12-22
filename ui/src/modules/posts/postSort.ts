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

/** Dates and views: newest or most first on the first click, as a reader looks for them. */
const NEWEST_FIRST = new Set<string>(['views', 'publishedAt', 'createdAt', 'updatedAt']);

/**
 * The order after a header click. The table cycles off, ascending, descending; a date or views
 * column cycles off, descending, ascending instead.
 */
export const nextPostSort = (
  current: TRecordTableSort | null,
  next: TRecordTableSort | null,
): TRecordTableSort | null => {
  const column = next?.by ?? current?.by;

  if (!column || !NEWEST_FIRST.has(column)) return next;

  if (current?.by !== column) return { by: column, direction: 'desc' };

  return current.direction === 'desc' ? { by: column, direction: 'asc' } : null;
};

/** Newest written first, so drafts and posts in review show beside what just went live. */
const DEFAULT_POST_SORT = { by: 'createdAt', direction: 'desc' } as const;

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
 * for `ListTable`. Off for the review queue, which keeps its own order.
 */
export const usePostSort = (enabled: boolean) => {
  const [sort, setSort] = useAtom(postSortState);

  if (!enabled) return { sort: undefined, sorting: undefined };

  // A sort turned off is the default order, and its header shows it, as on first open.
  const shown = PostSort.safeParse(sort).data ?? DEFAULT_POST_SORT;

  return {
    sort,
    sorting: {
      sort: shown,
      sortable: SORTABLE_POST_COLUMNS,
      onSortChange: (next: TRecordTableSort | null) => setSort(nextPostSort(shown, next)),
    },
  };
};
