import type { Sheets } from './reportSheets.ts';

type Sheet = Sheets[number];

/** What a report says above its tables: its title, then the days it covers. */
export interface Heading {
  title: string;
  period: string;
}

/**
 * The sheet with the report's title and period above its table, kept in view with its header.
 */
export const withHeading = (sheet: Sheet, { title, period }: Heading): Sheet => ({
  ...sheet,
  stickyRowsCount: (sheet.stickyRowsCount ?? 0) + 3,
  data: [[{ value: title, fontWeight: 'bold' }], [{ value: period }], [null], ...sheet.data],
});

/** A cell as text: its value, a date as the sheet writes it. */
const cellText = (cell: unknown, dateFormat = 'yyyy-mm-dd'): string => {
  const value = cell && typeof cell === 'object' && 'value' in cell ? cell.value : cell;

  if (value instanceof Date) {
    // Sheet dates already read the member's clock in UTC (`wallClock`).
    const iso = value.toISOString();

    return dateFormat.includes('h') ? iso.slice(0, 16).replace('T', ' ') : iso.slice(0, 10);
  }

  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }

  return '';
};

const rowsOf = (sheet: Sheet) =>
  sheet.data.map((row) => row.map((cell) => cellText(cell, sheet.dateFormat)));

/**
 * The report as tab-separated text, each sheet under its name: it pastes into a spreadsheet as
 * rows and columns.
 */
export const sheetsAsText = (sheets: Sheets, heading: Heading) =>
  [
    `${heading.title}\n${heading.period}`,
    ...sheets.map((sheet) =>
      [sheet.sheet ?? '', ...rowsOf(sheet).map((row) => row.join('\t'))].join('\n'),
    ),
  ].join('\n\n');

const escape = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

/** Columns a portrait page fits; a wider table (an hour of the day each) prints landscape, small. */
const PORTRAIT_COLUMNS = 12;

/**
 * The report as a page to print: its heading, then each sheet as a table, header first. With a
 * table too wide for a portrait page, the page turns landscape and that table's text shrinks to
 * fit every column.
 */
export const sheetsAsHtml = (sheets: Sheets, heading: Heading) => {
  const wide = sheets.some((sheet) => (sheet.data[0]?.length ?? 0) > PORTRAIT_COLUMNS);

  const tables = sheets.map((sheet) => {
    const [head = [], ...rows] = rowsOf(sheet);
    const widthClass = head.length > PORTRAIT_COLUMNS ? ' class="wide"' : '';

    const cells = (row: string[], tag: 'th' | 'td') =>
      `<tr>${row.map((cell) => `<${tag}>${escape(cell)}</${tag}>`).join('')}</tr>`;

    return `<h2>${escape(sheet.sheet ?? '')}</h2><table${widthClass}><thead>${cells(head, 'th')}</thead><tbody>${rows
      .map((row) => cells(row, 'td'))
      .join('')}</tbody></table>`;
  });

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escape(heading.title)}</title><style>
body{font:11px system-ui,sans-serif;color:#111;margin:24px}
h1{font-size:16px;margin:0}p{margin:4px 0 16px;color:#555}
h2{font-size:13px;margin:20px 0 6px;break-after:avoid}
table{border-collapse:collapse;width:100%}
th,td{border:1px solid #ccc;padding:3px 6px;text-align:left;vertical-align:top}
th{background:#f2f2f2}tr{break-inside:avoid}
table.wide{table-layout:fixed;font-size:8px}
table.wide th,table.wide td{padding:2px;overflow-wrap:anywhere}
table.wide th:first-child,table.wide td:first-child{width:9%}
${wide ? '@page{size:A4 landscape;margin:10mm}' : '@page{size:A4;margin:12mm}'}
</style></head><body><h1>${escape(heading.title)}</h1><p>${escape(heading.period)}</p>${tables.join('')}</body></html>`;
};

/**
 * Opens the browser's print dialog on the page, where the member saves it as a PDF. The tab's
 * title names the file while the dialog is open.
 */
export const printHtml = (html: string, fileName: string) => {
  const frame = document.createElement('iframe');

  frame.setAttribute('aria-hidden', 'true');
  frame.style.position = 'fixed';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  frame.srcdoc = html;
  document.body.append(frame);

  const title = document.title;

  frame.addEventListener('load', () => {
    const view = frame.contentWindow;

    if (!view) return;

    document.title = fileName;
    view.addEventListener('afterprint', () => {
      document.title = title;
      frame.remove();
    });
    view.focus();
    view.print();
  });
};
