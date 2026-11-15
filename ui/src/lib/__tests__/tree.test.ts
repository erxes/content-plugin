import { describe, expect, it } from 'vite-plus/test';
import { descendantsOf, flattenTree, move } from '~/lib/tree.ts';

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
