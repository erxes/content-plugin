import {
  IconExternalLink,
  IconLetterCase,
  IconLink,
  IconMenu2,
  IconPencil,
} from '@tabler/icons-react';
import { Badge, type RecordTableColumnDef, RecordTableInlineCell, useOpenRecord } from 'erxes-ui';
import { CodeCell, head, NameCell } from '~/components/list/cells.tsx';
import { type Menu, MORE_COLUMN } from '~/components/list/RowMenu.tsx';
import { useT } from '~/i18n/i18n.ts';
import { MENU_TYPE } from '~/lib/records.ts';
import type { MenuItem } from './MenuPanel.tsx';
import { useMenuActions } from './useMenuActions.ts';

/** A menu entry with its place in the menu's tree. */
type MenuRow = MenuItem & { depth: number };

/** Menu entries as a table, menu by menu: each label sits indented under its parent. */
export const useMenuColumns = (
  items: MenuItem[],
): { columns: RecordTableColumnDef<MenuRow>[]; rowMenu: (row: MenuRow) => Menu } => {
  const t = useT();
  const { open } = useOpenRecord();
  const rowActions = useMenuActions(items);
  const openOf = (item: MenuItem) => () => open({ contentType: MENU_TYPE, contentId: item.id });

  const actionsOf = (item: MenuItem) => [
    { label: 'Open', icon: IconPencil, onClick: openOf(item) },
    ...rowActions(item),
  ];

  return {
    rowMenu: (item) => ({ name: item.label, actions: actionsOf(item) }),
    columns: [
      MORE_COLUMN,
      {
        id: 'label',
        header: head(IconLetterCase, 'Label'),
        size: 300,
        cell: ({ row }) => (
          <NameCell depth={row.original.depth} onClick={openOf(row.original)}>
            <span className="truncate">{row.original.label}</span>
            {row.original.openInNewTab && (
              <IconExternalLink
                className="text-muted-foreground"
                aria-label={t('Open in a new tab')}
              />
            )}
          </NameCell>
        ),
      },
      {
        id: 'kind',
        header: head(IconMenu2, 'Menu'),
        size: 140,
        cell: ({ row }) => <span className="truncate px-2">{row.original.kind}</span>,
      },
      {
        id: 'url',
        header: head(IconLink, 'Address'),
        size: 300,
        cell: ({ row }) =>
          row.original.linkType !== 'url' && !row.original.linked ? (
            <RecordTableInlineCell>
              <Badge variant="destructive">{t('Target deleted')}</Badge>
            </RecordTableInlineCell>
          ) : (
            <CodeCell>{row.original.url}</CodeCell>
          ),
      },
    ],
  };
};
