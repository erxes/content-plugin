import {
  IconExternalLink,
  IconLetterCase,
  IconLink,
  IconMenu2,
  IconPencil,
  IconPlus,
  IconWorld,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Button, useOpenRecord, useListFilterParams } from 'erxes-ui';
import { Navigate, useParams } from 'react-router-dom';
import { ContentPage } from '~/components/ContentPage.tsx';
import { ListBar, type ListField } from '~/components/list/ListBar.tsx';
import { ListTable } from '~/components/list/ListTable.tsx';
import { MoreMenu } from '~/components/list/RowMenu.tsx';
import { useTreeFold } from '~/components/list/useTreeFold.ts';
import { useAccess } from '~/lib/access.tsx';
import { useT } from '~/i18n/i18n.ts';
import { inMenuOrder } from '~/lib/menus.ts';
import { MENU_LIST_TYPE, MENU_TYPE } from '~/lib/records.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { type MenuList, useMenuListMenu, useMenuLists } from './MenuListPanel.tsx';
import { useMenuColumns } from './menuColumns.tsx';
import { LINK_TYPES } from './linkTypes.ts';

/** Which menu, on the list of every menu. */
const menuField = (menus: MenuList[], menu: MenuList | undefined): ListField[] =>
  menu
    ? []
    : [
        {
          path: 'subject.kind',
          label: 'Menu',
          type: 'select',
          icon: IconMenu2,
          options: menus.map(({ code, name }) => ({ value: code, label: name })),
        },
      ];

/** What the bar narrows entries by; the API applies each (`menus.list`). On one menu, no Menu. */
const fieldsOf = (menus: MenuList[], menu: MenuList | undefined): ListField[] => [
  { path: 'subject.label', label: 'Label', type: 'text', icon: IconLetterCase },
  ...menuField(menus, menu),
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
 * Every entry (for moving among siblings), and the rows the bar leaves of the menu shown (all
 * when `menu` is undefined), menu by menu.
 */
const useEntries = (websiteId: string, menus: MenuList[], menu: MenuList | undefined) => {
  const { filter, search } = useListFilterParams();
  const all = useQuery(orpc.menus.list.queryOptions({ input: { websiteId } }));

  const shown = useQuery(
    orpc.menus.list.queryOptions({ input: { websiteId, search, filter, kind: menu?.code } }),
  );

  return {
    items: all.data ?? [],
    loading: shown.isPending,
    error: shown.error,
    rows: inMenuOrder(shown.data ?? [], menu ? [menu.code] : menus.map(({ code }) => code)),
  };
};

/** On one menu's page: change its name or code, or delete it, beside New entry. */
const MenuMenu = ({ menu }: { menu: MenuList }) => {
  const { open } = useOpenRecord();
  const actions = useMenuListMenu();

  return (
    <MoreMenu
      actions={[
        {
          label: 'Edit menu',
          icon: IconPencil,
          onClick: () => open({ contentType: MENU_LIST_TYPE, contentId: menu.id }),
        },
        ...actions(menu),
      ]}
    />
  );
};

/** The entries of `menu`, or of every menu; the website's menus are known. */
const EntriesPage = ({ menus, menu }: { menus: MenuList[]; menu: MenuList | undefined }) => {
  const t = useT();
  const { can } = useAccess();
  const { openNew } = useOpenRecord();
  const { websiteId, website } = useWebsite();
  const entries = useEntries(websiteId, menus, menu);
  const tree = useTreeFold('menus', entries.rows);
  const { columns, rowMenu } = useMenuColumns(entries.items, menus, tree.fold, !menu);
  const kind = menu?.code ?? menus[0]?.code;

  const add = () =>
    kind ? openNew(MENU_TYPE, { websiteId, kind }) : openNew(MENU_LIST_TYPE, { websiteId });

  return (
    <ContentPage
      icon={IconMenu2}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        menu ? { label: 'Menus', to: websitePath(websiteId, 'menus') } : { label: 'Menus' },
        ...(menu ? [{ label: menu.name }] : []),
      ]}
      filters={
        <ListBar
          id="menus"
          allLabel={menu ? 'All entries' : 'All menus'}
          fields={fieldsOf(menus, menu)}
          total={entries.loading ? undefined : entries.rows.length}
        />
      }
      actions={
        can('website.manage') && (
          <>
            {menu && <MenuMenu menu={menu} />}
            <Button onClick={add}>
              <IconPlus />
              {t(kind ? 'New entry' : 'New menu')}
            </Button>
          </>
        )
      }
    >
      <ListTable
        tableId="menus"
        columns={columns}
        rowMenu={rowMenu}
        rows={tree.rows}
        loading={entries.loading}
        error={entries.error}
        stickyColumns={['more', 'label']}
        empty={{
          icon: IconMenu2,
          title: kind ? 'No entries yet' : 'No menus yet',
          description: 'Menus are the links a website shows, such as its main or footer menu.',
          action: can('website.manage') && {
            label: kind ? 'New entry' : 'New menu',
            icon: IconPlus,
            onClick: add,
          },
        }}
      />
    </ContentPage>
  );
};

/**
 * `cms/:websiteId/menus`: every menu's entries, nested and ordered; `menus/:menuId`: one menu's.
 * A deleted menu's address goes back to all of them.
 */
export const MenusPage = () => {
  const { menuId } = useParams();
  const { websiteId } = useWebsite();
  const menus = useMenuLists(websiteId).data;

  if (!menus) return null;

  const menu = menus.find((each) => each.id === menuId);

  if (menuId && !menu) return <Navigate replace to={websitePath(websiteId, 'menus')} />;

  return <EntriesPage key={menuId ?? 'all'} menus={menus} menu={menu} />;
};
