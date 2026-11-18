import { IconCircleDashed, IconLetterCase, IconLink, IconPencil } from '@tabler/icons-react';
import { type RecordTableColumnDef, RecordTableInlineCell, useOpenRecord } from 'erxes-ui';
import { CodeCell, head, NameCell } from '~/components/list/cells.tsx';
import { type Menu, MORE_COLUMN, type RowAction } from '~/components/list/RowMenu.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { CATEGORY_TYPE } from '~/lib/records.ts';
import type { Outputs } from '~/lib/types.ts';
import { useCategoryActions } from './CategoryPanel.tsx';

/** A category with its place in the tree. */
type CategoryRow = Outputs['categories']['list']['categories'][number] & { depth: number };

/** The category tree as a table: each name sits indented under its parent. */
export const useCategoryColumns = (): {
  columns: RecordTableColumnDef<CategoryRow>[];
  rowMenu: (row: CategoryRow) => Menu;
} => {
  const { open } = useOpenRecord();
  const statusActions = useCategoryActions();

  const openOf = (category: CategoryRow) => () =>
    open({ contentType: CATEGORY_TYPE, contentId: category.id });

  const actions = (category: CategoryRow): RowAction[] => [
    { label: 'Open', icon: IconPencil, onClick: openOf(category) },
    ...statusActions(category),
  ];

  return {
    rowMenu: (category) => ({ name: category.name, actions: actions(category) }),
    columns: [
      MORE_COLUMN,
      {
        id: 'name',
        header: head(IconLetterCase, 'Name'),
        size: 320,
        cell: ({ row }) => (
          <NameCell depth={row.original.depth} onClick={openOf(row.original)}>
            <span className="truncate">{row.original.name}</span>
          </NameCell>
        ),
      },
      {
        id: 'slug',
        header: head(IconLink, 'Slug'),
        size: 240,
        cell: ({ row }) => <CodeCell>{row.original.slug}</CodeCell>,
      },
      {
        id: 'status',
        header: head(IconCircleDashed, 'Status'),
        size: 120,
        cell: ({ row }) => (
          <RecordTableInlineCell>
            <StatusBadge status={row.original.status} />
          </RecordTableInlineCell>
        ),
      },
    ],
  };
};
