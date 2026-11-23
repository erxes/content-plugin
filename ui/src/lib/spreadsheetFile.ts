import { z } from 'zod';

/** The files a spreadsheet field reads, for a file input's `accept`. */
export const SPREADSHEET_FILES = '.xlsx,.csv,.tsv';

/** The most a spreadsheet field takes from a file; a bigger table belongs in its own system. */
const MAX_ROWS = 500;
const MAX_COLUMNS = 50;

/** Why a file can't fill the grid, as English source text for the toast. */
export class SpreadsheetFileError extends Error {}

const EXCEL_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const isExcel = (file: File) => /\.xlsx$/iu.test(file.name) || file.type === EXCEL_TYPE;

const isText = (file: File) => /\.(?:csv|tsv)$/iu.test(file.name);

/** The delimiter used most in the first line: `,`, `;` (European Excel) or a tab. */
const delimiterOf = (text: string) => {
  const line = text.split(/\r?\n/u, 1)[0] ?? '';

  const counts = [',', ';', '\t'].map(
    (delimiter) => [delimiter, line.split(delimiter).length - 1] as const,
  );

  return counts.toSorted((a, b) => b[1] - a[1])[0]?.[0] ?? ',';
};

/** A cell as text: numbers and yes/no as written, a date as its day. */
const cellText = (value: unknown): string => {
  if (typeof value === 'string') return value.trim();

  if (typeof value === 'number' || typeof value === 'boolean') return String(value);

  if (value instanceof Date)
    return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);

  return '';
};

const Rows = z.array(z.array(z.unknown()));

const readExcel = async (file: File) => {
  const { default: readXlsxFile } = await import('read-excel-file/browser');
  const sheets = await readXlsxFile(file);

  return sheets[0]?.data ?? [];
};

const readText = async (file: File) => {
  const { parse } = await import('csv-parse/browser/esm/sync');
  const text = (await file.text()).replace(/^﻿/u, '');

  return Rows.parse(
    parse(text, {
      delimiter: delimiterOf(text),
      relax_column_count: true,
      relax_quotes: true,
      skip_empty_lines: true,
    }),
  );
};

const rowsOf = async (file: File) => {
  try {
    return await (isExcel(file) ? readExcel(file) : readText(file));
  } catch {
    throw new SpreadsheetFileError(
      'This file could not be read. Save it as .xlsx or .csv and try again.',
    );
  }
};

/**
 * The first sheet of an Excel (.xlsx) or CSV file (comma, semicolon or tab) as rows of text
 * cells, its first row the header, without its empty rows and the empty columns at its end.
 */
export const readSpreadsheet = async (file: File): Promise<string[][]> => {
  if (!isExcel(file) && !isText(file))
    throw new SpreadsheetFileError('Upload an .xlsx or .csv file.');

  const rows = (await rowsOf(file))
    .map((row) => row.map(cellText))
    .filter((row) => row.some(Boolean));

  const width = Math.max(0, ...rows.map((row) => row.findLastIndex(Boolean) + 1));

  if (!rows.length) throw new SpreadsheetFileError('This file has no cells to show.');

  if (rows.length > MAX_ROWS || width > MAX_COLUMNS)
    throw new SpreadsheetFileError('A spreadsheet field takes up to 500 rows and 50 columns.');

  return rows.map((row) => Array.from({ length: width }, (_cell, at) => row[at] ?? ''));
};
