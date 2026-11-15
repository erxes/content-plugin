import {
  IconArrowDown,
  IconArrowUp,
  IconLanguage,
  IconPencil,
  IconTrash,
} from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import type { RowAction } from '../../components/list/RowMenu.tsx';
import { siblingsOf } from '../../lib/menus.ts';
import { useCrud } from '../../lib/useCrud.ts';
import { client, orpc } from '../../orpc.ts';
import type { MenuItem } from './MenuSheet.tsx';

interface Move {
  item: MenuItem;
  other: MenuItem;
  delta: -1 | 1;
}

/** Each entry's actions: edit, translate, move among its siblings, delete with what is under it. */
export const useMenuRowActions = (items: MenuItem[]) => {
  const crud = useCrud(orpc.menus.key());
  const remove = useMutation(orpc.menus.remove.mutationOptions(crud));
  const swap = useMutation({
    // The two trade places; with equal orders the moved one steps past the other.
    mutationFn: async ({ item, other, delta }: Move) => {
      await client.menus.update({
        id: item.id,
        order: other.order === item.order ? item.order + delta : other.order,
      });
      await client.menus.update({ id: other.id, order: item.order });
    },
    ...crud,
  });
  const neighbour = (item: MenuItem, delta: -1 | 1) => {
    const siblings = siblingsOf(items, item);

    return siblings[siblings.findIndex((row) => row.id === item.id) + delta];
  };

  const move = (item: MenuItem, delta: -1 | 1) => {
    const other = neighbour(item, delta);

    if (other) swap.mutate({ item, other, delta });
  };
  const moves = (item: MenuItem): RowAction[] => [
    ...(neighbour(item, -1)
      ? [{ label: 'Move up', icon: IconArrowUp, onClick: () => move(item, -1) }]
      : []),
    ...(neighbour(item, 1)
      ? [{ label: 'Move down', icon: IconArrowDown, onClick: () => move(item, 1) }]
      : []),
  ];

  /** The row menu of an entry; `onTranslate` only when the website has other languages. */
  return (
    item: MenuItem,
    { onEdit, onTranslate }: { onEdit: () => void; onTranslate?: () => void },
  ): RowAction[] => [
    { label: 'Edit', icon: IconPencil, onClick: onEdit },
    ...(onTranslate ? [{ label: 'Translations', icon: IconLanguage, onClick: onTranslate }] : []),
    ...moves(item),
    {
      label: 'Delete',
      icon: IconTrash,
      destructive: true,
      onClick: () =>
        void crud
          .confirmDelete(item.label, 'Entries under it go too.')
          .then(() => remove.mutate({ id: item.id })),
    },
  ];
};
