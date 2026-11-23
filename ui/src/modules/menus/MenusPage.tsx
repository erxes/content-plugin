import {
  IconExternalLink,
  IconLetterCase,
  IconLink,
  IconMenu2,
  IconPlus,
  IconWorld,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Button, useOpenRecord, useListFilterParams } from 'erxes-ui';
import { ContentPage } from '~/components/ContentPage.tsx';
import { ListBar, type ListField } from '~/components/list/ListBar.tsx';
import { ListTable } from '~/components/list/ListTable.tsx';
import { useTreeFold } from '~/components/list/useTreeFold.ts';
import { useAccess } from '~/lib/access.tsx';
import { useT } from '~/i18n/i18n.ts';
import { groupMenus } from '~/lib/menus.ts';
import { MENU_TYPE } from '~/lib/records.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { useMenuColumns } from './menuColumns.tsx';
import { LINK_TYPES } from './linkTypes.ts';

/** What the bar narrows entries by; the API applies each (`menus.list`). */
const fieldsOf = (kinds: string[]): ListField[] => [
  { path: 'subject.label', label: 'Label', type: 'text', icon: IconLetterCase },
  {
    path: 'subject.kind',
    label: 'Menu',
    type: 'select',
    icon: IconMenu2,
    options: kinds.map((kind) => ({ value: kind, label: kind })),
  },
  {
    path: 'subject.linkType',
    label: 'Links to',
    type: 'select',
    icon: IconLink,
    options: LINK_TYPES,
  },
  { path: 'subject.url', label: 'Address', type: 'text', icon: IconWorld },
  {
    path: 'subject.openInNewTab',
    label: 'Open in a new tab',
    type: 'boolean',
    icon: IconExternalLink,
  },
];

/**
 * Every entry (for moving among siblings and the menus' names), and the rows the bar leaves,
 * menu by menu.
 */
const useMenus = (websiteId: string) => {
  const { filter, search } = useListFilterParams();
  const all = useQuery(orpc.menus.list.queryOptions({ input: { websiteId } }));
  const shown = useQuery(orpc.menus.list.queryOptions({ input: { websiteId, search, filter } }));
  const items = all.data ?? [];

  return {
    items,
    loading: shown.isPending,
    error: shown.error,
    kinds: groupMenus(items).map((group) => group.kind),
    rows: groupMenus(shown.data ?? []).flatMap((group) => group.items),
  };
};

/** `cms/:websiteId/menus`: every menu of the website, entries nested and ordered. */
export const MenusPage = () => {
  const t = useT();
  const { can } = useAccess();
  const { openNew } = useOpenRecord();
  const { websiteId, website } = useWebsite();
  const menus = useMenus(websiteId);
  const tree = useTreeFold('menus', menus.rows);
  const { columns, rowMenu } = useMenuColumns(menus.items, tree.fold);
  const add = () => openNew(MENU_TYPE, { websiteId });

  return (
    <ContentPage
      icon={IconMenu2}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Menus' },
      ]}
      filters={
        <ListBar
          id="menus"
          allLabel="All menus"
          fields={fieldsOf(menus.kinds)}
          total={menus.loading ? undefined : menus.rows.length}
        />
      }
      actions={
        can('website.manage') && (
          <Button onClick={add}>
            <IconPlus />
            {t('New entry')}
          </Button>
        )
      }
    >
      <ListTable
        tableId="menus"
        columns={columns}
        rowMenu={rowMenu}
        rows={tree.rows}
        loading={menus.loading}
        error={menus.error}
        stickyColumns={['more', 'label']}
        empty={{
          icon: IconMenu2,
          title: 'No menus yet',
          description: 'Menus are the links a website shows, such as its main or footer menu.',
          action: can('website.manage') && { label: 'New entry', icon: IconPlus, onClick: add },
        }}
      />
    </ContentPage>
  );
};
