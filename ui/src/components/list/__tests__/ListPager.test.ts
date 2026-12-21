import { describe, expect, it } from 'vite-plus/test';
import { pageNumbers } from '~/components/list/ListPager.tsx';

/** The pager's numbers as it draws them. */
const drawn = (page: number, pages: number) =>
  pageNumbers(page, pages)
    .map(({ number, gap }) => (gap ? `… ${number}` : String(number)))
    .join(' ');

describe('the page numbers under a list', () => {
  it('shows five in a row around the current page, with the first and the last', () => {
    expect(drawn(1, 8089)).toBe('1 2 3 4 5 … 8089');
    expect(drawn(5, 8089)).toBe('1 … 3 4 5 6 7 … 8089');
    expect(drawn(8089, 8089)).toBe('1 … 8085 8086 8087 8088 8089');
  });

  it('shows every page of a short list, once', () => {
    expect(drawn(1, 1)).toBe('1');
    expect(drawn(2, 3)).toBe('1 2 3');
    expect(drawn(4, 6)).toBe('1 2 3 4 5 6');
  });
});
