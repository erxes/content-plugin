import { describe, expect, it } from 'vite-plus/test';
import { descendantsOf, flattenTree, foldTree, move, narrowedTree } from '~/lib/tree.ts';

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

describe('narrowedTree', () => {
  const all = [
    { id: 'world', parentId: null, name: 'World' },
    { id: 'asia', parentId: 'world', name: 'Asia' },
    { id: 'china', parentId: 'asia', name: 'China' },
    { id: 'europe', parentId: 'world', name: 'Europe' },
    { id: 'sport', parentId: null, name: 'Sport' },
  ];

  const find = (id: string) => all.filter((row) => row.id === id);

  it('shows every row under a match, as not matching', () => {
    expect(
      narrowedTree(find('world'), all).map(({ id, context, path }) => [id, context, path]),
    ).toEqual([
      ['world', false, []],
      ['asia', true, []],
      ['china', true, []],
      ['europe', true, []],
    ]);
  });

  it('names what a match sits under when its parent is left out', () => {
    expect(narrowedTree(find('china'), all)).toEqual([
      { ...all[2], context: false, path: ['World', 'Asia'] },
    ]);
  });

  it('shows the matches alone until the whole list loads', () => {
    expect(narrowedTree(find('asia'), [])).toEqual([{ ...all[1], context: false, path: [] }]);
  });
});
