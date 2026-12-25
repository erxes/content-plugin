import { Table, useFormat } from 'erxes-ui';
import type { ReactNode } from 'react';

/**
 * A report's table: the name column, then the figures, right aligned. On a phone the figures
 * narrow and the name keeps room to read; past that the table scrolls sideways.
 */
export const ReportTable = ({ columns, children }: { columns: string[]; children: ReactNode }) => (
  <Table>
    <Table.Header>
      <Table.Row>
        {columns.map((column, index) => (
          <Table.Head key={column} className={index ? 'w-20 text-right sm:w-24' : 'min-w-32'}>
            {column}
          </Table.Head>
        ))}
      </Table.Row>
    </Table.Header>
    <Table.Body>{children}</Table.Body>
  </Table>
);

/** A figure's cell: the number right aligned, clear of the cell's edges as the heading is. */
export const Figure = ({ value }: { value: number }) => {
  const format = useFormat();

  return (
    <Table.Cell className="text-right">
      <span className="block px-2 tabular-nums">{format.number(value)}</span>
    </Table.Cell>
  );
};
