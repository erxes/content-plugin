import { describe, expect, it } from 'vite-plus/test';
import { inMenuOrder, siblingsOf } from '~/lib/menus.ts';

const main = { id: 'a', parentId: null, kind: 'main' };

const items = [
  { id: 'f', parentId: null, kind: 'footer' },
  main,
  { id: 'b', parentId: 'a', kind: 'main' },
  { id: 'c', parentId: null, kind: 'main' },
];

describe('menus', () => {
  it("puts each menu's entries in the menus' order, nested in order", () => {
    expect(inMenuOrder(items, ['footer', 'main']).map((item) => item.id)).toEqual([
      'f',
      'a',
      'b',
      'c',
    ]);
    expect(inMenuOrder(items, ['main']).map((item) => item.id)).toEqual(['a', 'b', 'c']);
  });

  it('finds siblings under the same parent', () => {
    expect(siblingsOf(items, main).map((item) => item.id)).toEqual(['a', 'c']);
  });
});
