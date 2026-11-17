import { IconArrowDown, IconArrowUp, IconTrash } from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import type { RowAction } from '~/components/list/RowMenu.tsx';
import { useAccess } from '~/lib/access.tsx';
import { siblingsOf } from '~/lib/menus.ts';
import { MENU_TYPE } from '~/lib/records.ts';
import { useCrud, useRemoveOptions } from '~/lib/useCrud.ts';
import { client, orpc } from '~/orpc.ts';
import type { MenuItem } from './MenuPanel.tsx';

interface Move {
  item: MenuItem;
  other: MenuItem;
  delta: -1 | 1;
}

/**
 * Each entry's actions, for its row menu and its panel's header: move among its siblings, and
 * delete with what is under it. None when the member may not manage the website.
 */
export const useMenuActions = (items: MenuItem[]) => {
  const { can } = useAccess();
  const crud = useCrud(orpc.menus.key());

  const remove = useMutation(
    orpc.menus.remove.mutationOptions(useRemoveOptions(orpc.menus.key(), MENU_TYPE)),
  );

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

  return (item: MenuItem): RowAction[] =>
    can('website.manage')
      ? [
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
        ]
      : [];
};
