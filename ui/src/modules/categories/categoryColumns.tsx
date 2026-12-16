import {
  IconCircleDashed,
  IconLetterCase,
  IconLink,
  IconNews,
  IconPencil,
} from '@tabler/icons-react';
import {
  RecordTable,
  type RecordTableColumnDef,
  RecordTableInlineCell,
  useFormat,
  useOpenRecord,
} from 'erxes-ui';
import { CodeCell, FigureCell, head, NameCell } from '~/components/list/cells.tsx';
import { type Menu, MORE_COLUMN, type RowAction } from '~/components/list/RowMenu.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useT } from '~/i18n/i18n.ts';
import { CATEGORY_TYPE } from '~/lib/records.ts';
import type { Outputs } from '~/lib/types.ts';
import { useCategoryActions } from './CategoryPanel.tsx';
import type { Narrowed, TreePlace } from '~/lib/tree.ts';
import type { TreeFold } from '~/components/list/useTreeFold.ts';

/** A category with its place in the tree. */
type CategoryRow = Outputs['categories']['list']['categories'][number] &
  TreePlace &
  Partial<Narrowed>;

/**
 * A category's name; in a filtered list, what it sits under before it, and a subcategory shown
 * only because its parent matched, muted.
 */
const CategoryName = ({ category }: { category: CategoryRow }) => {
  const t = useT();
  const path = category.path ?? [];

  return (
    <span className="flex min-w-0 items-center gap-1">
      {path.length > 0 && (
        <span
          className="shrink truncate text-muted-foreground"
          title={t('Under {{path}}', { path: path.join(' › ') })}
        >
          {path.join(' › ')} ›
        </span>
      )}
      <span className={category.context ? 'truncate text-muted-foreground' : 'truncate'}>
        {category.name}
      </span>
    </span>
  );
};

/** The category tree as a table: each name sits indented under its parent. */
export const useCategoryColumns = (
  websiteId: string,
  fold: TreeFold,
): {
  columns: RecordTableColumnDef<CategoryRow>[];
  rowMenu: (row: CategoryRow) => Menu;
  categoryActions: ReturnType<typeof useCategoryActions>;
} => {
  const { open } = useOpenRecord();
  const format = useFormat();
  const categoryActions = useCategoryActions(websiteId);

  const openOf = (category: CategoryRow) => () =>
    open({ contentType: CATEGORY_TYPE, contentId: category.id });

  const actions = (category: CategoryRow): RowAction[] => [
    { label: 'Open', icon: IconPencil, onClick: openOf(category) },
    ...categoryActions.actionsOf(category),
  ];

  return {
    categoryActions,
    rowMenu: (category) => ({ name: category.name, actions: actions(category) }),
    columns: [
      RecordTable.checkboxColumnOf<CategoryRow>(),
      MORE_COLUMN,
      {
        id: 'name',
        header: head(IconLetterCase, 'Name'),
        size: 320,
        cell: ({ row }) => (
          <NameCell tree={row.original} fold={fold} onClick={openOf(row.original)}>
            <CategoryName category={row.original} />
          </NameCell>
        ),
      },
      {
        id: 'posts',
        header: head(IconNews, 'Posts'),
        size: 100,
        cell: ({ row }) => <FigureCell value={format.number(row.original.postCount)} />,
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
