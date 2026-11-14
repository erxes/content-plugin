import { IconFileText, IconLanguage, IconPencil, IconPlus, IconTrash } from '@tabler/icons-react';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Button, Spinner } from 'erxes-ui';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ContentPage } from '../../components/ContentPage.tsx';
import { type Column, DataTable } from '../../components/DataTable.tsx';
import { Pager } from '../../components/Pager.tsx';
import { type RowAction, RowMenu } from '../../components/RowMenu.tsx';
import { SearchInput } from '../../components/SearchInput.tsx';
import { EmptyState } from '../../components/States.tsx';
import { TranslationsDialog } from '../../components/TranslationsDialog.tsx';
import { useAccess } from '../../lib/access.tsx';
import { dateTime } from '../../lib/format.ts';
import { useT } from '../../lib/i18n.ts';
import type { Outputs } from '../../lib/types.ts';
import { useCrud } from '../../lib/useCrud.ts';
import { useWebsite, websitePath } from '../../lib/website.ts';
import { orpc } from '../../orpc.ts';

type PageRow = Outputs['pages']['list']['pages'][number];

const PER_PAGE = 50;

const pageColumns = (
  t: (key: string) => string,
  actions: ((page: PageRow) => RowAction[]) | undefined,
): Column<PageRow>[] => [
  ...(actions
    ? [
        {
          key: 'more',
          header: '',
          className: 'w-10',
          cell: (page: PageRow) => <RowMenu name={page.name} actions={actions(page)} />,
        },
      ]
    : []),
  {
    key: 'name',
    header: t('Name'),
    cell: (page) => <span className="font-medium">{page.name}</span>,
  },
  {
    key: 'slug',
    header: t('Address'),
    cell: (page) => <span className="font-mono text-xs">/{page.slug}</span>,
  },
  {
    key: 'updated',
    header: t('Updated'),
    hideOnMobile: true,
    cell: (page) => dateTime(page.updatedAt),
  },
];

/** `cms/:websiteId/pages`: the website's fixed pages, such as About. */
export const PagesPage = () => {
  const t = useT();
  const navigate = useNavigate();
  const { can } = useAccess();
  const { websiteId, website } = useWebsite();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [translating, setTranslating] = useState<PageRow>();
  const crud = useCrud(orpc.pages.key());
  const remove = useMutation(orpc.pages.remove.mutationOptions(crud));
  const { data, isPending } = useQuery({
    ...orpc.pages.list.queryOptions({
      input: { websiteId, page, perPage: PER_PAGE, ...(search ? { search } : {}) },
    }),
    placeholderData: keepPreviousData,
  });
  const open = (row: PageRow) => void navigate(websitePath(websiteId, `pages/detail/${row.id}`));
  const actions = (row: PageRow): RowAction[] => [
    { label: 'Edit', icon: IconPencil, onClick: () => open(row) },
    ...((website?.languages.length ?? 0) > 1
      ? [{ label: 'Translations', icon: IconLanguage, onClick: () => setTranslating(row) }]
      : []),
    {
      label: 'Delete',
      icon: IconTrash,
      destructive: true,
      onClick: () => void crud.confirmDelete(row.name).then(() => remove.mutate({ id: row.id })),
    },
  ];
  const rows = data?.pages ?? [];

  return (
    <ContentPage
      icon={IconFileText}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Pages' },
      ]}
      toolbar={
        <SearchInput
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          className="w-56"
        />
      }
      actions={
        can('website.manage') && (
          <Button onClick={() => void navigate(websitePath(websiteId, 'pages/detail'))}>
            <IconPlus />
            {t('New page')}
          </Button>
        )
      }
    >
      {isPending && <Spinner className="m-6" />}
      {!isPending && !rows.length && <EmptyState icon={IconFileText} title={t('No pages yet')} />}
      {rows.length > 0 && (
        <DataTable
          columns={pageColumns(t, can('website.manage') ? actions : undefined)}
          rows={rows}
          rowKey={(row) => row.id}
          onRowClick={open}
        />
      )}
      <Pager page={page} perPage={PER_PAGE} total={data?.totalCount ?? 0} onPage={setPage} />
      {translating && website && (
        <TranslationsDialog
          objectType="page"
          objectId={translating.id}
          website={website}
          onClose={() => setTranslating(undefined)}
        />
      )}
    </ContentPage>
  );
};
