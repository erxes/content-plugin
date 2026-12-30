import {
  IconArrowRight,
  IconCalendar,
  IconLink,
  IconPencil,
  IconPlus,
  IconRoute,
  IconUser,
} from '@tabler/icons-react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Button, type RecordTableColumnDef, useListFilterParams, useOpenRecord } from 'erxes-ui';
import { ContentPage } from '~/components/ContentPage.tsx';
import { CodeCell, DateCell, head, NameCell } from '~/components/list/cells.tsx';
import { ListBar, type ListField } from '~/components/list/ListBar.tsx';
import { ListTable, nextPage } from '~/components/list/ListTable.tsx';
import { type Menu, MORE_COLUMN } from '~/components/list/RowMenu.tsx';
import { useT } from '~/i18n/i18n.ts';
import { REDIRECT_TYPE } from '~/lib/records.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { type Redirect, useRedirectActions } from './RedirectPanel.tsx';

const PER_PAGE = 30;

/** What the bar narrows redirects by; the API applies each (`redirects.list`). */
const FIELDS: ListField[] = [
  { path: 'subject.fromPath', label: 'Old address', type: 'text', icon: IconLink },
  { path: 'subject.toUrl', label: 'Opens', type: 'text', icon: IconArrowRight },
  { path: 'subject.createdBy', label: 'Created by', type: 'member', icon: IconUser },
  { path: 'subject.createdAt', label: 'Created', type: 'date', icon: IconCalendar },
];

const recordOf = (redirect: Redirect) => ({
  contentType: REDIRECT_TYPE,
  contentId: redirect.id,
});

const COLUMNS: RecordTableColumnDef<Redirect>[] = [
  MORE_COLUMN,
  {
    id: 'fromPath',
    header: head(IconLink, 'Old address'),
    size: 320,
    cell: ({ row }) => (
      <NameCell record={recordOf(row.original)}>
        <span className="truncate font-mono text-xs">{row.original.fromPath}</span>
      </NameCell>
    ),
  },
  {
    id: 'toUrl',
    header: head(IconArrowRight, 'Opens'),
    size: 320,
    cell: ({ row }) => <CodeCell>{row.original.toUrl}</CodeCell>,
  },
  {
    id: 'createdAt',
    header: head(IconCalendar, 'Created'),
    size: 180,
    cell: ({ row }) => <DateCell value={row.original.createdAt} />,
  },
];

/** `cms/:websiteId/settings/redirects`: old addresses that open another, such as an old site's. */
export const RedirectsPage = () => {
  const t = useT();
  const { open, openNew } = useOpenRecord();
  const { websiteId, website } = useWebsite();
  const { filter, search } = useListFilterParams();
  const actions = useRedirectActions();

  const query = useInfiniteQuery(
    orpc.redirects.list.infiniteOptions({
      input: (page: number) => ({ websiteId, page, perPage: PER_PAGE, search, filter }),
      initialPageParam: 1,
      getNextPageParam: nextPage(PER_PAGE),
    }),
  );

  const show = (redirect: Redirect) => open(recordOf(redirect));

  const rowMenu = (redirect: Redirect): Menu => ({
    name: redirect.fromPath,
    actions: [
      { label: 'Open', icon: IconPencil, onClick: () => show(redirect) },
      ...actions(redirect),
    ],
  });

  const add = () => openNew(REDIRECT_TYPE, { websiteId });

  return (
    <ContentPage
      icon={IconRoute}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Settings', to: websitePath(websiteId, 'settings') },
        { label: 'Redirects' },
      ]}
      filters={
        <ListBar
          id="redirects"
          allLabel="All redirects"
          fields={FIELDS}
          total={query.data?.pages[0]?.totalCount}
        />
      }
      actions={
        <Button onClick={add}>
          <IconPlus />
          {t('New redirect')}
        </Button>
      }
    >
      <ListTable
        tableId="redirects"
        columns={COLUMNS}
        rowMenu={rowMenu}
        rows={query.data?.pages.flatMap((page) => page.redirects) ?? []}
        loading={query.isPending}
        error={query.error}
        hasNextPage={query.hasNextPage}
        onFetchMore={() => void query.fetchNextPage()}
        empty={{
          icon: IconRoute,
          title: 'No redirects yet',
          description:
            'Send visitors of an old address to a new one. A post, page or category you rename needs none: its old address keeps working.',
          action: { label: 'New redirect', icon: IconPlus, onClick: add },
        }}
      />
    </ContentPage>
  );
};
