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

  it('keeps each image as its address on a line of its own', () => {
    expect(
      plainText(
        '<p>Steppe</p><figure><img src="/core/v1/files/a/download" alt="A"><figcaption>Dawn</figcaption></figure>',
      ),
    ).toBe('Steppe\n\u{E000}/core/v1/files/a/download\nDawn');
  });
});

describe('textChanges', () => {
  it('marks the words taken out and put in', () => {
    expect(textChanges('Heavy rain today', 'Light rain today')).toEqual([
      { value: 'Heavy', image: false, kind: 'removed', at: 0 },
      { value: 'Light', image: false, kind: 'added', at: 5 },
      { value: ' rain today', image: false, kind: 'same', at: 10 },
    ]);
  });

  it('marks the images taken out and put in, and keeps the others', () => {
    const before = plainText('<p>Lake</p><img src="/f/lake"><img src="/f/old">');
    const after = plainText('<p>Lake</p><img src="/f/lake"><img src="/f/new">');

    expect(
      textChanges(before, after)
        .filter((part) => part.image)
        .map((part) => [part.kind, part.value]),
    ).toEqual([
      ['same', '/f/lake'],
      ['removed', '/f/old'],
      ['added', '/f/new'],
    ]);
  });
});
