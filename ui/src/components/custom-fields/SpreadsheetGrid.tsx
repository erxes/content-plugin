import { IconHeading, IconTrash } from '@tabler/icons-react';
import { Button, Input, Table, type useItemKeys } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import { columnName, pasted, withCell, without } from '~/lib/spreadsheet.ts';

export interface GridProps {
  table: string[][];
  onChange: (table: string[][]) => void;
  /** Stable keys: cells have no ids, and a removed row or column must not hand its key on. */
  keys: { rows: ReturnType<typeof useItemKeys>; columns: ReturnType<typeof useItemKeys> };
}

/** The column letters, pinned while the rows scroll; each letter's column goes with one click. */
const HeaderRow = ({ table, onChange, keys }: GridProps) => {
  const t = useT();
  // Up to four columns share the width; more keep theirs and scroll sideways.
  const scrolls = (table[0]?.length ?? 0) > 4;

  return (
    <Table.Header className="sticky top-0 z-1">
      <Table.Row>
        <Table.Head className="w-12">
          <span className="sr-only">{t('Row')}</span>
        </Table.Head>
        {(table[0] ?? []).map((_cell, column) => (
          <Table.Head key={keys.columns.keyAt(column)} className={scrolls ? 'w-40' : undefined}>
            <div className="group/column flex items-center justify-between gap-1">
              {columnName(column)}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="opacity-0 group-hover/column:opacity-100 focus-visible:opacity-100"
                aria-label={t('Remove column {{column}}', { column: columnName(column) })}
                onClick={() => {
                  keys.columns.removed(column);
                  onChange(without(table, [], [column]));
                }}
              >
                <IconTrash />
              </Button>
            </div>
          </Table.Head>
        ))}
      </Table.Row>
    </Table.Header>
  );
};

/** A row's number, which turns into its remove button under the pointer or focus. */
const RowMark = ({ table, onChange, keys, row }: GridProps & { row: number }) => {
  const t = useT();

  if (row === 0) {
    return (
      <>
        <IconHeading aria-hidden="true" className="size-4 text-muted-foreground" />
        <span className="sr-only">{t('Headings')}</span>
      </>
    );
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="group/remove"
      aria-label={t('Remove row {{row}}', { row })}
      onClick={() => {
        keys.rows.removed(row);
        onChange(without(table, [row], []));
      }}
    >
      <span className="text-xs tabular-nums text-muted-foreground group-hover/sheet-row:hidden group-focus-visible/remove:hidden">
        {row}
      </span>
      <IconTrash className="hidden group-hover/sheet-row:block group-focus-visible/remove:block" />
    </Button>
  );
};

/** A row of cells. The first holds the headings. */
const BodyRow = ({ table, onChange, keys, row }: GridProps & { row: number }) => {
  const t = useT();

  return (
    <Table.Row className="group/sheet-row">
      <Table.Cell className="w-12">
        <div className="flex items-center justify-center">
          <RowMark table={table} onChange={onChange} keys={keys} row={row} />
        </div>
      </Table.Cell>
      {(table[row] ?? []).map((cell, column) => (
        <Table.Cell key={keys.columns.keyAt(column)}>
          <Input
            variant="flush"
            value={cell}
            placeholder={row === 0 ? t('Heading') : ''}
            aria-label={
              row === 0
                ? t('Heading of column {{column}}', { column: columnName(column) })
                : t('Row {{row}}, column {{column}}', { row, column: columnName(column) })
            }
            onChange={(event) => onChange(withCell(table, row, column, event.target.value))}
            onPaste={(event) => {
              const next = pasted(table, row, column, event.clipboardData.getData('text/plain'));

              if (!next) return;

              event.preventDefault();
              onChange(next);
            }}
          />
        </Table.Cell>
      ))}
    </Table.Row>
  );
};

/**
 * The grid, as core's editable tables are: a card of flush cells. About ten rows show at once
 * and the rest scroll under the pinned column letters; wide grids scroll sideways inside the
 * field, never widening the form.
 */
export const SpreadsheetGrid = (props: GridProps) => (
  <div className="max-h-96 overflow-auto contain-inline-size">
    <Table variant="card">
      <HeaderRow {...props} />
      <Table.Body>
        {props.table.map((_cells, row) => (
          <BodyRow key={props.keys.rows.keyAt(row)} {...props} row={row} />
        ))}
      </Table.Body>
    </Table>
  </div>
);
