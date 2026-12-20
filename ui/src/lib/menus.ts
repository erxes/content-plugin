import { flattenTree } from './tree.ts';

/** Menu entries in their menus' order (`codes`), each menu's in tree order. */
export const inMenuOrder = <T extends { id: string; parentId: string | null; kind: string }>(
  items: T[],
  codes: string[],
) => codes.flatMap((code) => flattenTree(items.filter((item) => item.kind === code)));

/** The entries sharing a parent with `id`, in order: what moving up or down swaps with. */
export const siblingsOf = <T extends { id: string; parentId: string | null; kind: string }>(
  items: T[],
  item: T,
) => items.filter((other) => other.kind === item.kind && other.parentId === item.parentId);
