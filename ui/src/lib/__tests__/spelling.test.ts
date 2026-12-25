import { describe, expect, it } from 'vite-plus/test';
import { mongolianWords } from '~/lib/spelling.ts';

const wordsOf = (text: string) => mongolianWords(text).map(({ word }) => word);

describe('the words of a text the Mongolian dictionary judges', () => {
  it('are the Cyrillic ones of two letters or more, hyphens and capitals included', () => {
    expect(wordsOf('Өнөөдөр, «улаан-час» УИХ-ын Ёс б.')).toEqual([
      'Өнөөдөр',
      'улаан-час',
      'УИХ-ын',
      'Ёс',
    ]);
  });

  it('leave out numbers, other alphabets and endings joined to them', () => {
    expect(wordsOf('Facebook-ийн 2026 онд 3-р API-аас content.mn')).toEqual(['онд']);
  });

  it('say where each stands in the text as typed, though the word itself is composed', () => {
    const text = `Энэ ${'сайн'.normalize('NFD')} байна`;
    const [, good] = mongolianWords(text);

    expect(good).toEqual({ word: 'сайн', start: 4, end: 9 });
  });
});
