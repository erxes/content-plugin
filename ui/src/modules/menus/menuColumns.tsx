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
import { linkLabel } from './linkTypes.ts';
import { useMenuActions } from './useMenuActions.ts';
import type { TreePlace } from '~/lib/tree.ts';
import type { TreeFold } from '~/components/list/useTreeFold.ts';

/** A menu entry with its place in the menu's tree. */
type MenuRow = MenuItem & TreePlace;

/** What an entry links to, by kind and name: "Categories · Sport, Arts"; a typed address as is. */
const LinkCell = ({ item }: { item: MenuItem }) => {
  const t = useT();

  if (item.linkType === 'url') return <CodeCell>{item.url}</CodeCell>;

  if (!item.linked.length) {
    return (
      <RecordTableInlineCell>
        <Badge variant="destructive">{t('Target deleted')}</Badge>
      </RecordTableInlineCell>
    );
  }

  const kind = item.linked.length > 1 ? 'Categories' : linkLabel(item.linkType);

  return (
    <span className="truncate px-2" title={item.url}>
      <span className="text-muted-foreground">{t(kind)} · </span>
      {item.linked.map((target) => target.title).join(', ')}
    </span>
  );
};

/**
 * Menu entries as a table, menu by menu: each label sits indented under its parent. `withMenu`
 * adds the column naming each entry's menu, for the list of every menu.
 */
export const useMenuColumns = (
  items: MenuItem[],
  menus: { code: string; name: string }[],
  fold: TreeFold,
  withMenu: boolean,
): { columns: RecordTableColumnDef<MenuRow>[]; rowMenu: (row: MenuRow) => Menu } => {
  const t = useT();
  const menuName = new Map(menus.map((menu) => [menu.code, menu.name]));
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
          <NameCell tree={row.original} fold={fold} onClick={openOf(row.original)}>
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
      ...(withMenu
        ? [
            {
              id: 'kind',
              header: head(IconMenu2, 'Menu'),
              size: 140,
              cell: ({ row }: { row: { original: MenuRow } }) => (
                <span className="truncate px-2">
                  {menuName.get(row.original.kind) ?? row.original.kind}
                </span>
              ),
            },
          ]
        : []),
      {
        id: 'url',
        header: head(IconLink, 'Links to'),
        size: 320,
        cell: ({ row }) => <LinkCell item={row.original} />,
      },
    ],
  };
};
