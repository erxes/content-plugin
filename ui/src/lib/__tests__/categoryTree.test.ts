import { describe, expect, it } from 'vite-plus/test';
import { categoryOptions, categoryTree, type TreeNode, treeRows } from '~/lib/categoryTree.ts';

const CATEGORIES = [
  { id: 'news', name: 'News', parentId: null },
  { id: 'regions', name: 'Regions', parentId: null },
  { id: 'darkhan', name: 'Darkhan', parentId: 'regions' },
  { id: 'orkhon', name: 'Orkhon', parentId: 'regions' },
  { id: 'sports', name: 'Sports', parentId: null },
];

/** The tree as indented names, a dash per level. */
const lines = (nodes: TreeNode[], depth = 0): string[] =>
  nodes.flatMap((node) => [`${'-'.repeat(depth)}${node.name}`, ...lines(node.children, depth + 1)]);

describe('categoryTree', () => {
  it('puts each category under its parent', () => {
    expect(lines(categoryTree(CATEGORIES))).toEqual([
      'News',
      'Regions',
      '-Darkhan',
      '-Orkhon',
      'Sports',
    ]);
  });

  it('keeps the matches with the parents that lead to them', () => {
    expect(lines(categoryTree(CATEGORIES, 'dark'))).toEqual(['Regions', '-Darkhan']);
    expect(lines(categoryTree(CATEGORIES, 'regions'))).toEqual(['Regions']);
  });

  it('makes a category whose parent is not in the list a root', () => {
    expect(lines(categoryTree(CATEGORIES.filter((category) => category.id !== 'regions')))).toEqual(
      ['News', 'Darkhan', 'Orkhon', 'Sports'],
    );
  });
});

describe('treeRows', () => {
  it('lists each category after its parent, one level deeper', () => {
    expect(treeRows(CATEGORIES).map((row) => `${row.depth} ${row.name}`)).toEqual([
      '0 News',
      '0 Regions',
      '1 Darkhan',
      '1 Orkhon',
      '0 Sports',
    ]);
  });

  it('keeps a match under the parents that lead to it', () => {
    expect(treeRows(CATEGORIES, 'ORKH').map((row) => `${row.depth} ${row.name}`)).toEqual([
      '0 Regions',
      '1 Orkhon',
    ]);
  });
});

describe('categoryOptions', () => {
  it('names each category after the ones above it, in tree order', () => {
    expect(categoryOptions(CATEGORIES)).toEqual([
      { value: 'news', label: 'News' },
      { value: 'regions', label: 'Regions' },
      { value: 'darkhan', label: 'Regions › Darkhan' },
      { value: 'orkhon', label: 'Regions › Orkhon' },
      { value: 'sports', label: 'Sports' },
    ]);
  });
});
