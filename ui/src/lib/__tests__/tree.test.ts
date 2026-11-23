import { describe, expect, it } from 'vite-plus/test';
import { descendantsOf, flattenTree, foldTree, move } from '~/lib/tree.ts';

const rows = [
  { id: 'b', parentId: 'a' },
  { id: 'a', parentId: null },
  { id: 'c', parentId: 'b' },
  { id: 'd', parentId: 'gone' },
];

describe('trees', () => {
  it('orders parents before children with depths; orphans go to the top', () => {
    expect(flattenTree(rows).map((row) => [row.id, row.depth])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 2],
      ['d', 0],
    ]);
  });

  it('counts the rows right under each, and folds them away', () => {
    const tree = [
      { id: 'a', parentId: null },
      { id: 'a1', parentId: 'a' },
      { id: 'a1x', parentId: 'a1' },
      { id: 'a2', parentId: 'a' },
      { id: 'b', parentId: null },
    ];

    const flat = flattenTree(tree);

    expect(flat.map(({ id, children }) => [id, children])).toEqual([
      ['a', 2],
      ['a1', 1],
      ['a1x', 0],
      ['a2', 0],
      ['b', 0],
    ]);
    expect(foldTree(flat, new Set(['a1'])).map((row) => row.id)).toEqual(['a', 'a1', 'a2', 'b']);
    expect(foldTree(flat, new Set(['a'])).map((row) => row.id)).toEqual(['a', 'b']);
  });

  it('survives a cycle', () => {
    const cycle = [
      { id: 'x', parentId: 'y' },
      { id: 'y', parentId: 'x' },
    ];

    expect(flattenTree(cycle)).toEqual([]);
  });

  it('finds what is under a row', () => {
    expect([...descendantsOf(rows, 'a')].toSorted()).toEqual(['a', 'b', 'c']);
  });

  it('moves items within bounds', () => {
    expect(move(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(move(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });
});
