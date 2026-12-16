/** A category as the tree needs it. */
export interface TreeCategory {
  id: string;
  name: string;
  parentId: string | null;
  /** How many posts are in it, where the list counts them. */
  postCount?: number;
}

/** A category with the categories below it. */
export interface TreeNode {
  id: string;
  name: string;
  postCount?: number;
  children: TreeNode[];
}

/**
 * The categories as a tree, siblings in the order given. A category whose parent isn't in the
 * list, such as one outside a limited member's categories, is a root of its own. With `search`,
 * only the matches stay, with the parents that lead to them.
 */
export const categoryTree = (categories: TreeCategory[], search = ''): TreeNode[] => {
  const known = new Set(categories.map((category) => category.id));
  const childrenOf = new Map<string | null, TreeCategory[]>();

  for (const category of categories) {
    const parent = category.parentId && known.has(category.parentId) ? category.parentId : null;

    childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), category]);
  }

  const term = search.trim().toLocaleLowerCase();

  const build = (parent: string | null): TreeNode[] =>
    (childrenOf.get(parent) ?? []).flatMap((category) => {
      const children = build(category.id);
      const matches = !term || category.name.toLocaleLowerCase().includes(term);

      return matches || children.length
        ? [{ id: category.id, name: category.name, postCount: category.postCount, children }]
        : [];
    });

  return build(null);
};
