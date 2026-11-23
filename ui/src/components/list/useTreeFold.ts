import { storedFamily } from 'erxes-ui';
import { useAtom } from 'jotai';
import { z } from 'zod';
import { foldTree, type TreePlace } from '~/lib/tree.ts';

/** The rows folded away in each tree list, remembered in this browser. */
const foldedState = storedFamily({
  key: 'erxes:content:tree-folded',
  schema: z.array(z.string()),
  initial: [],
});

/** How a tree list folds: whether a row is folded, folding it, and whether the list nests at all. */
export interface TreeFold {
  isFolded: (id: string) => boolean;
  toggle: (id: string) => void;
  /** Some row has rows under it, so every row keeps room for the fold button. */
  nested: boolean;
}

/** A tree list's rows with the folded ones' rows left out, and how to fold them. */
export const useTreeFold = <T extends TreePlace>(list: string, rows: T[]) => {
  const [folded, setFolded] = useAtom(foldedState(list));
  const set = new Set(folded);

  const fold: TreeFold = {
    isFolded: (id) => set.has(id),
    toggle: (id) => setFolded(set.has(id) ? folded.filter((item) => item !== id) : [...folded, id]),
    nested: rows.some((row) => row.children > 0),
  };

  return { rows: foldTree(rows, set), fold };
};
