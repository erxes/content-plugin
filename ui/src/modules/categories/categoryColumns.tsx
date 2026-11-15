import {
  IconCircleDashed,
  IconLanguage,
  IconLetterCase,
  IconLink,
  IconPencil,
  IconToggleLeft,
  IconTrash,
} from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import { type RecordTableColumnDef, RecordTableInlineCell } from 'erxes-ui';
import { useSheetParam } from '~/components/FormSheet.tsx';
import { CodeCell, head, NameCell } from '~/components/list/cells.tsx';
import { moreColumn, type RowAction } from '~/components/list/RowMenu.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useAccess } from '~/lib/access.tsx';
import { useCrud } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';
import type { Category } from './CategorySheet.tsx';

/** A category with its place in the tree. */
type CategoryRow = Category & { depth: number };

const useRowActions = (translatable: boolean) => {
  const { can } = useAccess();
  const edit = useSheetParam('category');
  const translate = useSheetParam('translate');
  const crud = useCrud(orpc.categories.key());
  const toggle = useMutation(orpc.categories.toggleStatus.mutationOptions(crud));
  const remove = useMutation(orpc.categories.remove.mutationOptions(crud));

  return (category: Category): RowAction[] =>
    can('website.manage')
      ? [
          { label: 'Edit', icon: IconPencil, onClick: () => edit.open(category.id) },
          ...(translatable
            ? [
                {
                  label: 'Translations',
                  icon: IconLanguage,
                  onClick: () => translate.open(category.id),
                },
              ]
            : []),
          {
            label: category.status === 'active' ? 'Deactivate' : 'Activate',
            icon: IconToggleLeft,
            onClick: () => toggle.mutate({ id: category.id }),
          },
          {
            label: 'Delete',
            icon: IconTrash,
            destructive: true,
            onClick: () =>
              void crud
                .confirmDelete(
                  category.name,
                  'Posts lose this category; the ones under it move to the top level.',
                )
                .then(() => remove.mutate({ id: category.id })),
          },
        ]
      : [];
};

/** The category tree as a table: each name sits indented under its parent. */
export const useCategoryColumns = (translatable: boolean): RecordTableColumnDef<CategoryRow>[] => {
  const { can } = useAccess();
  const edit = useSheetParam('category');
  const actions = useRowActions(translatable);

  return [
    moreColumn<CategoryRow>((category) => ({ name: category.name, actions: actions(category) })),
    {
      id: 'name',
      header: head(IconLetterCase, 'Name'),
      size: 320,
      cell: ({ row }) => (
        <NameCell
          depth={row.original.depth}
          onClick={can('website.manage') ? () => edit.open(row.original.id) : undefined}
        >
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
  ];
};
