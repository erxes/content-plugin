import { describe, expect, it } from 'vite-plus/test';
import { readSpreadsheet } from '~/lib/spreadsheetFile.ts';

const csv = (text: string, name = 'sizes.csv') => new File([text], name, { type: 'text/csv' });

describe('spreadsheet files', () => {
  it('reads a CSV in any common delimiter, without empty rows or trailing empty columns', async () => {
    await expect(
      readSpreadsheet(csv('﻿Size,Price,\r\nS,"1,200",\r\n,,\r\nM,12,\r\n')),
    ).resolves.toEqual([
      ['Size', 'Price'],
      ['S', '1,200'],
      ['M', '12'],
    ]);
    await expect(readSpreadsheet(csv('Size;Price\nS;10\nM'))).resolves.toEqual([
      ['Size', 'Price'],
      ['S', '10'],
      ['M', ''],
    ]);
    await expect(readSpreadsheet(csv('Size\tPrice\nS\t10', 'sizes.tsv'))).resolves.toEqual([
      ['Size', 'Price'],
      ['S', '10'],
    ]);
  });

  it('refuses other files, empty ones and ones too big for a field', async () => {
    await expect(readSpreadsheet(csv('a,b', 'sizes.xls'))).rejects.toThrow(
      'Upload an .xlsx or .csv file.',
    );
    await expect(readSpreadsheet(csv(',,\n,,'))).rejects.toThrow('This file has no cells to show.');
    await expect(readSpreadsheet(csv('x\n'.repeat(501)))).rejects.toThrow('up to 500 rows');
    await expect(
      readSpreadsheet(csv(Array.from({ length: 51 }, () => 'x').join(','))),
    ).rejects.toThrow('50 columns');
  });
});
