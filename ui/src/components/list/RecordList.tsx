import { Empty, RecordTable, type RecordTableColumnDef } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useT } from '../../lib/i18n.ts';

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
  empty = 'Nothing here yet',
  emptyHint,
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
  /** English source text. */
  empty?: string;
  /** English source text under `empty`. */
  emptyHint?: string;
  children?: ReactNode;
}) => {
  const t = useT();

  if (error) return <p className="m-3 text-sm text-destructive">{error.message}</p>;

  return (
    <RecordTable.Provider
      columns={columns}
      data={rows}
      stickyColumns={stickyColumns}
      className="m-3"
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
      {!loading && !rows.length && (
        <Empty className="absolute inset-x-0 top-1/4">
          <Empty.Header>
            <Empty.Title>{t(empty)}</Empty.Title>
            {emptyHint && <Empty.Description>{t(emptyHint)}</Empty.Description>}
          </Empty.Header>
        </Empty>
      )}
      {children}
    </RecordTable.Provider>
  );
};
