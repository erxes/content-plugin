import { flattenTree } from './tree.ts';

/** Menu entries by kind (main first, then the rest by name), each kind in tree order. */
export const groupMenus = <T extends { id: string; parentId: string | null; kind: string }>(
  items: T[],
) => {
  const kinds = [...new Set(items.map((item) => item.kind))].toSorted((a, b) =>
    a === 'main' ? -1 : b === 'main' ? 1 : a.localeCompare(b),
  );

  return kinds.map((kind) => ({
    kind,
    items: flattenTree(items.filter((item) => item.kind === kind)),
  }));
};

/** The entries sharing a parent with `id`, in order: what moving up or down swaps with. */
export const siblingsOf = <T extends { id: string; parentId: string | null; kind: string }>(
  items: T[],
  item: T,
) => items.filter((other) => other.kind === item.kind && other.parentId === item.parentId);
