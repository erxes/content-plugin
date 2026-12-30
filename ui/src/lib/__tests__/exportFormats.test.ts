import { describe, expect, it } from 'vite-plus/test';
import { sheetsAsHtml, sheetsAsText, withHeading } from '@/reports/exportFormats.ts';
import { daysOf } from '@/reports/period.ts';
import { categoriesSheet, sheet, type SheetText } from '@/reports/reportSheets.ts';
import { cardBook } from '@/reports/workbooks.ts';

const heading = { title: 'News - Reports - Writers', period: '2026-11-23 – 2026-12-22' };

const writers = sheet(
  'Writers',
  [
    ['Writer', 20],
    ['Published', 10],
    ['Last post', 12],
  ],
  [
    ['Болд', 8, new Date('2026-12-20T00:00:00Z')],
    ['<Desk> & co', 0, null],
  ],
);

describe('report exports', () => {
  it('heads each Excel sheet with the title and period, kept in view with the header', () => {
    const headed = withHeading(writers, heading);

    expect(headed.data.slice(0, 4)).toEqual([
      [{ value: heading.title, fontWeight: 'bold' }],
      [{ value: heading.period }],
      [null],
      writers.data[0],
    ]);
    expect(headed.stickyRowsCount).toBe(4);
  });

  it('copies the report as tab-separated rows under its heading', () => {
    const text = sheetsAsText([writers], heading);
    const [, , sheetName, header, first, second] = text.split('\n').filter(Boolean);

    expect(text.startsWith(`${heading.title}\n${heading.period}\n\n`)).toBe(true);
    expect([sheetName, header, first, second]).toEqual([
      'Writers',
      'Writer\tPublished\tLast post',
      `Болд\t8\t${new Date('2026-12-20T00:00:00Z').toISOString().slice(0, 10)}`,
      '<Desk> & co\t0\t',
    ]);
  });

  it('prints the report as tables, its text escaped', () => {
    const html = sheetsAsHtml([writers], heading);

    expect(html).toContain('<h1>News - Reports - Writers</h1>');
    expect(html).toContain('<p>2026-11-23 – 2026-12-22</p>');
    expect(html).toContain('<th>Writer</th><th>Published</th><th>Last post</th>');
    expect(html).toContain('<td>&lt;Desk&gt; &amp; co</td>');
  });

  it('prints a table wider than a portrait page landscape, the others as they are', () => {
    const hours = sheet(
      'When posts go live',
      [
        ['Weekday', 12],
        ...Array.from({ length: 24 }, (_, hour): [string, number] => [String(hour), 6]),
      ],
      [['Monday', ...Array.from({ length: 24 }, () => 0)]],
    );

    expect(sheetsAsHtml([writers], heading)).toContain('@page{size:A4;');
    expect(sheetsAsHtml([writers], heading)).not.toContain('class="wide"');

    const both = sheetsAsHtml([writers, hours], heading);

    expect(both).toContain('@page{size:A4 landscape;');
    expect(both.match(/<table class="wide">/g)).toHaveLength(1);
  });

  it("names a range's days, today as the last of a rolling one", () => {
    const now = new Date('2026-12-22T05:00:00Z');

    expect(daysOf({ from: new Date('2026-11-23T00:00:00Z') }, now)).toEqual({
      from: '2026-11-23',
      to: '2026-12-22',
    });
    expect(daysOf({}, now)).toEqual({ from: null, to: '2026-12-22' });
  });

  it("exports a card's sheet alone", () => {
    const text: SheetText = {
      t: (words) => words,
      writerName: () => '',
      memberName: () => undefined,
      eventText: () => '',
      weekday: String,
    };

    const book = cardBook((words) =>
      categoriesSheet([{ id: 'c1', name: 'Спорт', published: 76, views: 34_021 }], words),
    );

    expect(book.members).toEqual([]);
    expect(book.sheets(text).map((one) => one.data)).toEqual([
      [
        [
          { value: 'Category', fontWeight: 'bold' },
          { value: 'Published', fontWeight: 'bold' },
          { value: 'Views', fontWeight: 'bold' },
        ],
        ['Спорт', 76, 34_021],
      ],
    ]);
  });
});
