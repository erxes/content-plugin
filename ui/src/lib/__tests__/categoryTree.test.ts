import { describe, expect, it } from 'vite-plus/test';
import { categoryTree, type TreeNode } from '~/lib/categoryTree.ts';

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
