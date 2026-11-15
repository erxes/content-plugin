import { IconMenu2, IconPlus } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Button } from 'erxes-ui';
import { useQueryState } from 'nuqs';
import { ContentPage } from '~/components/ContentPage.tsx';
import { useSheetParam } from '~/components/FormSheet.tsx';
import {
  ListFilter,
  matchesSearch,
  useFiltered,
  useSearchParam,
} from '~/components/list/ListFilter.tsx';
import { RecordList } from '~/components/list/RecordList.tsx';
import { TranslationsSheet } from '~/components/TranslationsSheet.tsx';
import { useAccess } from '~/lib/access.tsx';
import { useT } from '~/i18n/i18n.ts';
import { groupMenus } from '~/lib/menus.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { useMenuColumns } from './menuColumns.tsx';
import { MenuSheet } from './MenuSheet.tsx';

/** Every entry, and the rows under the filter bar: one menu, or all menu by menu, searched by label and address. */
const useMenus = (websiteId: string) => {
  const search = useSearchParam();
  const [kind] = useQueryState('kind');
  const query = useQuery(orpc.menus.list.queryOptions({ input: { websiteId } }));
  const items = query.data ?? [];
  const shown = items.filter(
    (item) => (!kind || item.kind === kind) && matchesSearch(search, item.label, item.url),
  );

  return {
    ...query,
    items,
    kind,
    kinds: groupMenus(items).map((group) => group.kind),
    rows: groupMenus(shown).flatMap((group) => group.items),
  };
};

/** `cms/:websiteId/menus`: every menu of the website, entries nested and ordered. */
export const MenusPage = () => {
  const t = useT();
  const { can } = useAccess();
  const { websiteId, website } = useWebsite();
  const edit = useSheetParam('menu');
  const translate = useSheetParam('translate');
  const menus = useMenus(websiteId);
  const editing = menus.items.find((item) => item.id === edit.openId);
  const columns = useMenuColumns(menus.items, (website?.languages.length ?? 0) > 1);
  const filtered = useFiltered(['kind']);

  return (
    <ContentPage
      icon={IconMenu2}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Menus' },
      ]}
      filters={
        <ListFilter
          id="menus"
          fields={[
            {
              key: 'kind',
              label: 'Menu',
              icon: IconMenu2,
              options: menus.kinds.map((kind) => ({ value: kind, label: kind })),
            },
          ]}
          total={menus.rows.length}
        />
      }
      actions={
        can('website.manage') && (
          <Button onClick={() => edit.open()}>
            <IconPlus />
            {t('New entry')}
          </Button>
        )
      }
    >
      <RecordList
        tableId="menus"
        columns={columns}
        rows={menus.rows}
        loading={menus.isPending}
        error={menus.error}
        stickyColumns={['more', 'label']}
        filtered={filtered}
        empty={{
          icon: IconMenu2,
          title: 'No menus yet',
          description: 'Menus are the links a website shows, such as its main or footer menu.',
          action: can('website.manage') && {
            label: 'New entry',
            icon: IconPlus,
            onClick: () => edit.open(),
          },
        }}
      />
      <MenuSheet
        open={edit.isNew || Boolean(editing)}
        websiteId={websiteId}
        item={editing}
        items={menus.items}
        kind={menus.kind ?? 'main'}
        onClose={edit.close}
      />
      <TranslationsSheet
        objectType="menu"
        objectId={translate.openId ?? undefined}
        website={website}
        onClose={translate.close}
      />
    </ContentPage>
  );
};
