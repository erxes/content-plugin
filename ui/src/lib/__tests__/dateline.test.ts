import { describe, expect, it } from 'vite-plus/test';
import { datelineHtml } from '~/lib/dateline.ts';

const day = new Date(2026, 11, 10);

describe('a new post’s dateline', () => {
  it('writes the day in Mongolian words, as a news agency does', () => {
    expect(datelineHtml('Улаанбаатар, {date} /МОНЦАМЭ/.', 'mn', day)).toBe(
      '<p><strong>Улаанбаатар, 2026 оны арванхоёрдугаар сарын 10 /МОНЦАМЭ/.</strong></p>',
    );
    expect(datelineHtml('{date}', 'mn', new Date(2026, 0, 3))).toBe(
      '<p><strong>2026 оны нэгдүгээр сарын 3</strong></p>',
    );
  });

  it('writes the long date in other languages, and keeps the text as text', () => {
    expect(datelineHtml('Ulaanbaatar, {date} <AP> & co.', 'en', day)).toBe(
      '<p><strong>Ulaanbaatar, December 10, 2026 &lt;AP&gt; &amp; co.</strong></p>',
    );
  });

  it('is nothing when the website has none', () => {
    expect(datelineHtml('  ', 'mn', day)).toBe('');
  });
});
