import { Table, cn } from 'erxes-ui';
import type { ReactNode } from 'react';
import { Fragment } from 'react';
import { useT } from '../lib/i18n.ts';

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
  /** Hidden below the `md` breakpoint to keep small screens readable. */
  hideOnMobile?: boolean;
}

/*
 * erxes-ui's Table is tuned for the record-table grid (unpadded fixed-height
 * cells, a border on every cell, fixed layout). These lists render plain
 * content, so cells get padding, wrapping and horizontal rules only.
 */
const TABLE = 'table-auto bg-transparent';
const HEAD_ROW = 'hover:bg-transparent [&>th]:border-b';
const HEAD = 'h-9 px-3 whitespace-nowrap bg-muted/40 text-muted-foreground';
const BODY = '[&>tr:last-child>td]:border-b-0';
const ROW = '[&>td:first-child]:border-l-0';
const CELL = 'h-auto px-3 py-2.5 whitespace-normal border-r-0';

export const DataTable = <T,>({
  columns,
  rows,
  rowKey,
  onRowClick,
  renderBelow,
  empty,
  className,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  /** Extra content shown in a full-width row under a row. */
  renderBelow?: (row: T) => ReactNode;
  empty?: ReactNode;
  className?: string;
}) => {
  const t = useT();

  if (!rows.length && empty) return empty;

  // erxes lists put the row menu first, so ours sits in the same place on every list.
  const ordered = [
    ...columns.filter((column) => column.key === 'more'),
    ...columns.filter((column) => column.key !== 'more'),
  ];

  const responsive = (column: Column<T>, base: string) =>
    cn(base, column.className, column.hideOnMobile && 'hidden md:table-cell');

  return (
    <div className={cn('overflow-x-auto', className)}>
      <Table className={TABLE}>
        <Table.Header>
          <Table.Row className={HEAD_ROW}>
            {ordered.map((column) => (
              <Table.Head key={column.key} className={responsive(column, HEAD)}>
                {typeof column.header === 'string' ? t(column.header) : column.header}
              </Table.Head>
            ))}
          </Table.Row>
        </Table.Header>
        <Table.Body className={BODY}>
          {rows.map((row) => {
            const below = renderBelow?.(row);

            return (
              <Fragment key={rowKey(row)}>
                <Table.Row
                  className={cn(
                    ROW,
                    onRowClick &&
                      'cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring/70',
                  )}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  onKeyDown={
                    onRowClick
                      ? (event) => {
                          if (event.key === 'Enter') onRowClick(row);
                        }
                      : undefined
                  }
                  tabIndex={onRowClick ? 0 : undefined}
                >
                  {ordered.map((column) => (
                    <Table.Cell key={column.key} className={responsive(column, CELL)}>
                      {column.cell(row)}
                    </Table.Cell>
                  ))}
                </Table.Row>
                {below && (
                  <Table.Row className={cn(ROW, 'hover:bg-transparent')}>
                    <Table.Cell colSpan={columns.length} className={cn(CELL, 'bg-muted/30 p-0')}>
                      {below}
                    </Table.Cell>
                  </Table.Row>
                )}
              </Fragment>
            );
          })}
        </Table.Body>
      </Table>
    </div>
  );
};
