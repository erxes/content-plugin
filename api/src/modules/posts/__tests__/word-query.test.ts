import { describe, expect, it } from 'vite-plus/test';
import { wordQuery } from '../query.ts';

describe('wordQuery', () => {
  it('turns each word into a lower-case prefix, all required', () => {
    expect(wordQuery('Монгол Улс')).toBe('монгол:* & улс:*');
    expect(wordQuery('COVID-19, 2026')).toBe('covid:* & 19:* & 2026:*');
  });

  it('lets only letters and digits through, so tsquery syntax is never read', () => {
    expect(wordQuery("a' & b | !c :* (d)")).toBe('a:* & b:* & c:* & d:*');
    expect(wordQuery(' ... ')).toBe('');
  });

  it('keeps the first ten words', () => {
    expect(wordQuery('1 2 3 4 5 6 7 8 9 10 11 12').split(' & ')).toHaveLength(10);
  });
});
