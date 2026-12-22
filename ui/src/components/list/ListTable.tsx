import type { Icon } from '@tabler/icons-react';
import {
  Button,
  Empty,
  ListFilterEmpty,
  RecordTable,
  type RecordTableColumnDef,
  type TRecordTableSort,
} from 'erxes-ui';
import type { ComponentProps, ReactNode } from 'react';
import { ListPager } from './ListPager.tsx';
import { type Menu, RowMenuContext } from './RowMenu.tsx';
import { useT } from '~/i18n/i18n.ts';

/** The next page number while pages loaded so far hold fewer rows than the total. */
export const nextPage =
  (perPage: number) =>
  (last: { totalCount: number }, all: unknown[]): number | undefined =>
    all.length * perPage < last.totalCount ? all.length + 1 : undefined;

/** The records behind the rows selected in the surrounding `RecordList`. */
export const useSelectedRows = <T extends { id: string }>(rows: T[]) => {
  const selection = RecordTable.useRecordTableState((state) => state.rowSelection);

  return rows.filter((row) => selection[row.id]);
};

/** What an empty list says: what it is for and its add button, or, when filters hide every row, that nothing matches. */
export interface ListEmpty {
  icon: Icon;
  /** English source text. */
  title: string;
  /** English source text. */
  description?: string;
  /** The list's add button. */
  action?: { label: string; icon: Icon; onClick: () => void } | false;
}

/** The list's own empty state; while a filter or search narrows it, core's, with Clear filters. */
const EmptyList = ({ empty }: { empty: ListEmpty }) => {
  const t = useT();
  const { icon: EmptyIcon, action } = empty;

  return (
    <ListFilterEmpty
      fallback={
        <Empty className="absolute inset-x-0 top-1/4">
          <Empty.Header>
            <Empty.Media variant="icon">
              <EmptyIcon />
            </Empty.Media>
            <Empty.Title>{t(empty.title)}</Empty.Title>
            {empty.description && <Empty.Description>{t(empty.description)}</Empty.Description>}
          </Empty.Header>
          {action && (
            <Button onClick={action.onClick}>
              <action.icon />
              {t(action.label)}
            </Button>
          )}
        </Empty>
      }
    />
  );
};

/**
 * A list as core's record table: rows load as the table scrolls, or a page at a time with `pager`
 * under it; `empty` shows when there are none, and `children` (a selection bar) sit over it.
 */
export const ListTable = <T extends { id: string }>({
  tableId,
  columns,
  rows,
  loading,
  error,
  hasNextPage,
  onFetchMore,
  stickyColumns,
  empty,
  rowMenu,
  pager,
  sorting,
  children,
}: {
  /** Where the table keeps its column layout. */
  tableId: string;
  columns: RecordTableColumnDef<T>[];
  rows: T[];
  loading: boolean;
  error?: Error | null;
  hasNextPage?: boolean;
  onFetchMore?: () => void;
  stickyColumns?: string[];
  empty: ListEmpty;
  /** Each row's menu, for the columns' `MORE_COLUMN`. */
  rowMenu?: (row: T) => Menu;
  /** The page shown, for a list loaded a page at a time. */
  pager?: ComponentProps<typeof ListPager>;
  /** The order the rows come in, and the columns a click on their header sorts by. */
  sorting?: {
    sort: TRecordTableSort | null;
    sortable: readonly string[];
    onSortChange: (sort: TRecordTableSort | null) => void;
  };
  children?: ReactNode;
}) => {
  if (error) return <p className="m-3 text-sm text-destructive">{error.message}</p>;

  const menuAt = (index: number) => {
    const row = rows[index];

    return row && rowMenu ? rowMenu(row) : undefined;
  };

  return (
    <RowMenuContext value={menuAt}>
      <RecordTable.Provider
        columns={columns}
        data={rows}
        stickyColumns={stickyColumns}
        className="relative m-3"
        tableId={`content_${tableId}`}
        {...sorting}
      >
        <RecordTable.CursorProvider dataLength={rows.length} hasNextPage={Boolean(hasNextPage)}>
          <RecordTable>
            <RecordTable.Header />
            <RecordTable.Body>
              {loading ? <RecordTable.RowSkeleton rows={8} /> : <RecordTable.RowList />}
              <RecordTable.CursorForwardSkeleton handleFetchMore={() => onFetchMore?.()} />
            </RecordTable.Body>
          </RecordTable>
        </RecordTable.CursorProvider>
        {!loading && !rows.length && <EmptyList empty={empty} />}
        {children}
      </RecordTable.Provider>
      {pager && <ListPager {...pager} />}
    </RowMenuContext>
  );
};
