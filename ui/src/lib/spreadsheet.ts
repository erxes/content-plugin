/** The least a spreadsheet field's grid shows: a header row and one row under it, two columns. */
const MIN_ROWS = 2;
export const MIN_COLUMNS = 2;

const blankRow = (width: number) => Array.from({ length: width }, () => '');

/** The table as the grid shows it: every row as wide as the widest, and at least the least. */
export const gridOf = (table: string[][]) => {
  const width = Math.max(MIN_COLUMNS, ...table.map((row) => row.length));

  const rows = [
    ...table,
    ...Array.from({ length: Math.max(0, MIN_ROWS - table.length) }, () => []),
  ];

  return rows.map((row) => Array.from({ length: width }, (_, at) => row[at] ?? ''));
};

export const withCell = (table: string[][], row: number, column: number, text: string) =>
  table.map((cells, rowAt) =>
    rowAt === row ? cells.map((cell, columnAt) => (columnAt === column ? text : cell)) : cells,
  );

export const withRow = (table: string[][]) => [...table, blankRow(table[0]?.length ?? MIN_COLUMNS)];

export const withColumn = (table: string[][]) => table.map((cells) => [...cells, '']);

/** The table without the rows and columns at those places. */
export const without = (table: string[][], rows: number[], columns: number[]) =>
  table
    .filter((_cells, rowAt) => !rows.includes(rowAt))
    .map((cells) => cells.filter((_cell, columnAt) => !columns.includes(columnAt)));

/** A column's name as spreadsheets give it: A to Z, then AA, AB and on. */
export const columnName = (column: number): string =>
  (column >= 26 ? columnName(Math.floor(column / 26) - 1) : '') +
  String.fromCodePoint(65 + (column % 26));

/**
 * The table with cells copied from a spreadsheet (lines of tab-separated cells) laid in from
 * `row` and `column`, grown to fit; null for text of one cell, which pastes as text.
 */
export const pasted = (table: string[][], row: number, column: number, text: string) => {
  if (!text.includes('\t') && !text.includes('\n')) return null;

  const cells = text
    .replaceAll('\r', '')
    .replace(/\n$/u, '')
    .split('\n')
    .map((line) => line.split('\t'));

  const height = Math.max(table.length, row + cells.length);

  const width = Math.max(
    table[0]?.length ?? 0,
    column + Math.max(...cells.map((line) => line.length)),
  );

  return Array.from({ length: height }, (_row, rowAt) =>
    Array.from(
      { length: width },
      (_cell, columnAt) =>
        cells[rowAt - row]?.[columnAt - column] ?? table[rowAt]?.[columnAt] ?? '',
    ),
  );
};
