import { describe, expect, it } from 'vite-plus/test';
import { humanize, languageName, listOf } from '~/lib/format.ts';

describe('format', () => {
  it('splits typed lists', () => {
    expect(listOf(' a\nb, a ,,\n')).toEqual(['a', 'b']);
    expect(listOf('')).toEqual([]);
  });

  it('names languages and statuses', () => {
    expect(languageName('mn')).toBe('Mongolian');
    expect(languageName('de')).toBe('DE');
    expect(humanize('all_authors')).toBe('All authors');
  });
});
