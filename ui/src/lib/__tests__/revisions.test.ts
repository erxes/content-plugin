import { describe, expect, it } from 'vite-plus/test';
import { plainText, textChanges } from '~/lib/revisions.ts';

describe('plainText', () => {
  it('keeps the words a reader sees, a line per block', () => {
    expect(
      plainText(
        '<h2>Улаанбаатар</h2><p>Rain &amp; wind,<br>then <strong>sun</strong>&nbsp;&#8212; &#x41;.</p><ul><li>One</li><li>Two</li></ul>',
      ),
    ).toBe('Улаанбаатар\nRain & wind,\nthen sun — A.\nOne\nTwo');
  });
});

describe('textChanges', () => {
  it('marks the words taken out and put in', () => {
    expect(textChanges('Heavy rain today', 'Light rain today')).toEqual([
      { value: 'Heavy', kind: 'removed', at: 0 },
      { value: 'Light', kind: 'added', at: 5 },
      { value: ' rain today', kind: 'same', at: 10 },
    ]);
  });
});
