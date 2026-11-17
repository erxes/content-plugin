import { describe, expect, it } from 'vite-plus/test';
import { groupMenus, siblingsOf } from '~/lib/menus.ts';

const main = { id: 'a', parentId: null, kind: 'main' };

const items = [
  { id: 'f', parentId: null, kind: 'footer' },
  main,
  { id: 'b', parentId: 'a', kind: 'main' },
  { id: 'c', parentId: null, kind: 'main' },
];

describe('menus', () => {
  it('groups by kind with main first, nested in order', () => {
    expect(
      groupMenus(items).map((group) => [group.kind, group.items.map((item) => item.id)]),
    ).toEqual([
      ['main', ['a', 'b', 'c']],
      ['footer', ['f']],
    ]);
  });

  it('finds siblings under the same parent', () => {
    expect(siblingsOf(items, main).map((item) => item.id)).toEqual(['a', 'c']);
  });
});
