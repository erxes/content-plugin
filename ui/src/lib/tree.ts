/** Where a row sits in its tree: how deep, and how many rows sit right under it. */
export interface TreePlace {
  id: string;
  depth: number;
  children: number;
}

/** Rows in tree order, each with its place in it; a row whose parent is missing sits at the top. */
export const flattenTree = <T extends { id: string; parentId: string | null }>(rows: T[]) => {
  const ids = new Set(rows.map((row) => row.id));
  const children = new Map<string | null, T[]>();

  for (const row of rows) {
    const parent = row.parentId && ids.has(row.parentId) ? row.parentId : null;

    children.set(parent, [...(children.get(parent) ?? []), row]);
  }

  const out: (T & TreePlace)[] = [];
  const seen = new Set<string>();

  const walk = (parent: string | null, depth: number) => {
    for (const row of children.get(parent) ?? []) {
      if (seen.has(row.id)) continue;

      seen.add(row.id);
      out.push({ ...row, depth, children: children.get(row.id)?.length ?? 0 });
      walk(row.id, depth + 1);
    }
  };

  walk(null, 0);

  return out;
};

/** Tree-ordered rows without the ones under a folded row. */
export const foldTree = <T extends TreePlace>(rows: T[], folded: ReadonlySet<string>) => {
  let hiddenBelow: number | null = null;

  return rows.filter((row) => {
    if (hiddenBelow !== null && row.depth > hiddenBelow) return false;

    hiddenBelow = folded.has(row.id) ? row.depth : null;

    return true;
  });
};

/** The row's id and the ids under it: what it can't be moved under. */
export const descendantsOf = (rows: { id: string; parentId: string | null }[], id: string) => {
  const found = new Set([id]);
  let grew = true;

  while (grew) {
    grew = false;

    for (const row of rows) {
      if (row.parentId && found.has(row.parentId) && !found.has(row.id)) {
        found.add(row.id);
        grew = true;
      }
    }
  }

  return found;
};

/** The list with the item at `index` moved one place up (-1) or down (1). */
export const move = <T>(list: T[], index: number, delta: -1 | 1) => {
  const target = index + delta;

  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return list;

  const next = [...list];
  const [item] = next.splice(index, 1);

  if (item !== undefined) next.splice(target, 0, item);

  return next;
};

/** A row of a narrowed tree list: whether it matched, and what sits above it. */
export interface Narrowed {
  /** Not a match: shown because it sits under one. */
  context: boolean;
  /** The names above a row whose parent isn't shown, top first; empty for a top row. */
  path: string[];
}

/**
 * A filtered tree list in context: the matches, every row under each, flagged as not matching,
 * and above each match whose parent is left out, the names it sits under. `all` is the whole
 * list in order; until it loads, the matches alone.
 */
export const narrowedTree = <T extends { id: string; parentId: string | null; name: string }>(
  matches: T[],
  all: T[],
): (T & Narrowed)[] => {
  const matched = new Set(matches.map((row) => row.id));
  const byId = new Map(all.map((row) => [row.id, row]));
  const shown = new Set(matched);

  for (const id of matched) for (const below of descendantsOf(all, id)) shown.add(below);

  const pathOf = (row: T) => {
    const names: string[] = [];
    const seen = new Set([row.id]);
    let parent = row.parentId ? byId.get(row.parentId) : undefined;

    while (parent && !seen.has(parent.id)) {
      seen.add(parent.id);
      names.unshift(parent.name);
      parent = parent.parentId ? byId.get(parent.parentId) : undefined;
    }

    return names;
  };

  const rows = [
    ...all.filter((row) => shown.has(row.id)),
    ...matches.filter((row) => !byId.has(row.id)),
  ];

  return rows.map((row) => ({
    ...row,
    context: !matched.has(row.id),
    path: row.parentId && shown.has(row.parentId) ? [] : pathOf(row),
  }));
};
