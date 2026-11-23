import { describe, expect, it } from 'vite-plus/test';
import { columnName, gridOf, pasted, withColumn, without, withRow } from '~/lib/spreadsheet.ts';

describe('spreadsheet grid', () => {
  it('shows at least a header and a row, two columns, every row as wide', () => {
    expect(gridOf([])).toEqual([
      ['', ''],
      ['', ''],
    ]);
    expect(gridOf([['A', 'B', 'C'], ['1']])).toEqual([
      ['A', 'B', 'C'],
      ['1', '', ''],
    ]);
  });

  it('adds and removes rows and columns', () => {
    const table = gridOf([['A', 'B']]);

    expect(withRow(table)).toHaveLength(3);
    expect(withColumn(table)[0]).toEqual(['A', 'B', '']);
    expect(
      without(
        [
          ['A', 'B', 'C'],
          ['1', '2', '3'],
          ['4', '5', '6'],
        ],
        [1],
        [0, 2],
      ),
    ).toEqual([['B'], ['5']]);
  });

  it('names columns as spreadsheets do', () => {
    expect([0, 1, 25, 26, 27, 51, 52, 701, 702].map(columnName)).toEqual([
      'A',
      'B',
      'Z',
      'AA',
      'AB',
      'AZ',
      'BA',
      'ZZ',
      'AAA',
    ]);
  });

  it('lays pasted cells in from where they land, growing the grid; one cell pastes as text', () => {
    const table = gridOf([['Size', 'Price']]);

    expect(pasted(table, 1, 0, 'S\t10\r\nM\t12\r\n')).toEqual([
      ['Size', 'Price'],
      ['S', '10'],
      ['M', '12'],
    ]);
    expect(pasted(table, 0, 1, 'Price\tStock')).toEqual([
      ['Size', 'Price', 'Stock'],
      ['', '', ''],
    ]);
    expect(pasted(table, 0, 0, 'Just text')).toBeNull();
  });
});
