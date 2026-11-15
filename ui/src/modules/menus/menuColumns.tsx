import { IconExternalLink, IconLetterCase, IconLink, IconMenu2 } from '@tabler/icons-react';
import { Badge, type RecordTableColumnDef, RecordTableInlineCell } from 'erxes-ui';
import { useSheetParam } from '~/components/FormSheet.tsx';
import { CodeCell, head, NameCell } from '~/components/list/cells.tsx';
import { moreColumn } from '~/components/list/RowMenu.tsx';
import { useAccess } from '~/lib/access.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { MenuItem } from './MenuSheet.tsx';
import { useMenuRowActions } from './useMenuActions.ts';

/** A menu entry with its place in the menu's tree. */
type MenuRow = MenuItem & { depth: number };

/** Menu entries as a table, menu by menu: each label sits indented under its parent. */
export const useMenuColumns = (
  items: MenuItem[],
  translatable: boolean,
): RecordTableColumnDef<MenuRow>[] => {
  const t = useT();
  const { can } = useAccess();
  const edit = useSheetParam('menu');
  const translate = useSheetParam('translate');
  const rowActions = useMenuRowActions(items);
  const actionsOf = (item: MenuItem) =>
    can('website.manage')
      ? rowActions(item, {
          onEdit: () => edit.open(item.id),
          ...(translatable ? { onTranslate: () => translate.open(item.id) } : {}),
        })
      : [];

  return [
    moreColumn<MenuRow>((item) => ({ name: item.label, actions: actionsOf(item) })),
    {
      id: 'label',
      header: head(IconLetterCase, 'Label'),
      size: 300,
      cell: ({ row }) => (
        <NameCell
          depth={row.original.depth}
          onClick={can('website.manage') ? () => edit.open(row.original.id) : undefined}
        >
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
  ];
};
