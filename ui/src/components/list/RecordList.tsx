import type { Icon } from '@tabler/icons-react';
import { Button, Empty, RecordTable, type RecordTableColumnDef } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useT } from '~/i18n/i18n.ts';

/** The next page number while pages loaded so far hold fewer rows than the total. */
export const nextPage =
  (perPage: number) =>
  (last: { totalCount: number }, all: unknown[]): number | undefined =>
    all.length * perPage < last.totalCount ? all.length + 1 : undefined;

/** The cursor of the next keyset page (core's `cursorPageOf`), while there is one. */
export const nextCursor = (last: {
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
}): string | undefined =>
  last.pageInfo.hasNextPage ? (last.pageInfo.endCursor ?? undefined) : undefined;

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
  /** The list's add button, shown while nothing filters it. */
  action?: { label: string; icon: Icon; onClick: () => void } | false;
}

const EmptyList = ({ empty, filtered }: { empty: ListEmpty; filtered: boolean }) => {
  const t = useT();
  const { icon: EmptyIcon, action } = empty;
  const description = filtered ? 'Change the filters or search.' : empty.description;

  return (
    <Empty className="absolute inset-x-0 top-1/4">
      <Empty.Header>
        <Empty.Media variant="icon">
          <EmptyIcon />
        </Empty.Media>
        <Empty.Title>{t(filtered ? 'Nothing matches' : empty.title)}</Empty.Title>
        {description && <Empty.Description>{t(description)}</Empty.Description>}
      </Empty.Header>
      {!filtered && action && (
        <Button onClick={action.onClick}>
          <action.icon />
          {t(action.label)}
        </Button>
      )}
    </Empty>
  );
};

/**
 * A list as core's record table: rows load as the table scrolls, `empty` shows
 * when there are none, and `children` (a selection bar) sit over it.
 */
export const RecordList = <T extends { id: string }>({
  tableId,
  columns,
  rows,
  loading,
  error,
  hasNextPage,
  onFetchMore,
  stickyColumns,
  empty,
  filtered = false,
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
  /** Whether search or a filter narrows the list (`useListQuery().filtered`). */
  filtered?: boolean;
  children?: ReactNode;
}) => {
  if (error) return <p className="m-3 text-sm text-destructive">{error.message}</p>;

  return (
    <RecordTable.Provider
      columns={columns}
      data={rows}
      stickyColumns={stickyColumns}
      className="relative m-3"
      tableId={`content_${tableId}`}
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
      {!loading && !rows.length && <EmptyList empty={empty} filtered={filtered} />}
      {children}
    </RecordTable.Provider>
  );
};
