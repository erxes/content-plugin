import {
  IconCalendar,
  IconFileText,
  IconLanguage,
  IconLetterCase,
  IconLink,
  IconPencil,
  IconPlus,
  IconTrash,
} from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import { Button, type RecordTableColumnDef } from 'erxes-ui';
import { Link, useNavigate } from 'react-router-dom';
import { ContentPage } from '~/components/ContentPage.tsx';
import { useSheetParam } from '~/components/FormSheet.tsx';
import { CodeCell, DateCell, head, NameCell } from '~/components/list/cells.tsx';
import { languageField, ListFilter, useFiltered } from '~/components/list/ListFilter.tsx';
import { RecordList } from '~/components/list/RecordList.tsx';
import { moreColumn, type RowAction } from '~/components/list/RowMenu.tsx';
import { TranslationsSheet } from '~/components/TranslationsSheet.tsx';
import { useAccess } from '~/lib/access.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { Outputs } from '~/lib/types.ts';
import { useCrud } from '~/lib/useCrud.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { usePages } from './usePages.ts';

type PageRow = Outputs['pages']['list']['pages'][number];

const usePageColumns = (translatable: boolean): RecordTableColumnDef<PageRow>[] => {
  const t = useT();
  const navigate = useNavigate();
  const { can } = useAccess();
  const translate = useSheetParam('translate');
  const crud = useCrud(orpc.pages.key());
  const remove = useMutation(orpc.pages.remove.mutationOptions(crud));
  const editorOf = (page: PageRow) => websitePath(page.websiteId, `pages/detail/${page.id}`);
  const actions = (page: PageRow): RowAction[] =>
    can('website.manage')
      ? [
          { label: 'Edit', icon: IconPencil, onClick: () => void navigate(editorOf(page)) },
          ...(translatable
            ? [
                {
                  label: 'Translations',
                  icon: IconLanguage,
                  onClick: () => translate.open(page.id),
                },
              ]
            : []),
          {
            label: 'Delete',
            icon: IconTrash,
            destructive: true,
            onClick: () =>
              void crud.confirmDelete(page.name).then(() => remove.mutate({ id: page.id })),
          },
        ]
      : [];

  return [
    moreColumn<PageRow>((page) => ({ name: page.name, actions: actions(page) })),
    {
      id: 'name',
      header: head(IconLetterCase, 'Name'),
      size: 320,
      cell: ({ row }) => (
        <NameCell to={editorOf(row.original)}>
          <span className="truncate">{row.original.name}</span>
          {!row.original.translated && (
            <span className="text-xs text-muted-foreground">{t('not translated')}</span>
          )}
        </NameCell>
      ),
    },
    {
      id: 'slug',
      header: head(IconLink, 'Address'),
      size: 240,
      cell: ({ row }) => <CodeCell>/{row.original.slug}</CodeCell>,
    },
    {
      id: 'updatedAt',
      header: head(IconCalendar, 'Updated'),
      size: 160,
      cell: ({ row }) => <DateCell value={row.original.updatedAt} />,
    },
  ];
};

/** `cms/:websiteId/pages`: the website's fixed pages, such as About. */
export const PagesPage = () => {
  const t = useT();
  const { can } = useAccess();
  const { websiteId, website } = useWebsite();
  const translate = useSheetParam('translate');
  const list = usePages(websiteId);
  const columns = usePageColumns((website?.languages.length ?? 0) > 1);
  const navigate = useNavigate();
  const filtered = useFiltered(['language']);

  return (
    <ContentPage
      icon={IconFileText}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Pages' },
      ]}
      filters={<ListFilter id="pages" fields={languageField(website)} total={list.total} />}
      actions={
        can('website.manage') && (
          <Button render={<Link to={websitePath(websiteId, 'pages/detail')} />}>
            <IconPlus />
            {t('New page')}
          </Button>
        )
      }
    >
      <RecordList
        tableId="pages"
        columns={columns}
        rows={list.pages}
        loading={list.loading}
        error={list.error}
        hasNextPage={list.hasNextPage}
        onFetchMore={list.fetchMore}
        stickyColumns={['more', 'name']}
        filtered={filtered}
        empty={{
          icon: IconFileText,
          title: 'No pages yet',
          description: 'Pages are fixed parts of the website, such as About or Contact.',
          action: can('website.manage') && {
            label: 'New page',
            icon: IconPlus,
            onClick: () => void navigate(websitePath(websiteId, 'pages/detail')),
          },
        }}
      />
      <TranslationsSheet
        objectType="page"
        objectId={translate.openId ?? undefined}
        website={website}
        onClose={translate.close}
      />
    </ContentPage>
  );
};
