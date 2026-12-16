import {
  IconCalendar,
  IconCircleDashed,
  IconFileText,
  IconLetterCase,
  IconLink,
  IconPencil,
  IconPlus,
  IconToggleLeft,
  IconTrash,
  IconUser,
} from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import { Button, RecordTable, type RecordTableColumnDef, RecordTableInlineCell } from 'erxes-ui';
import { Link, useNavigate } from 'react-router-dom';
import { ContentPage } from '~/components/ContentPage.tsx';
import { CodeCell, DateCell, head, NameCell } from '~/components/list/cells.tsx';
import { languageField, ListBar, type ListField } from '~/components/list/ListBar.tsx';
import { ListTable } from '~/components/list/ListTable.tsx';
import { EditingBy } from '~/components/locks/EditingBy.tsx';
import { type Menu, MORE_COLUMN, type RowAction } from '~/components/list/RowMenu.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useAccess } from '~/lib/access.tsx';
import { humanize } from '~/lib/format.ts';
import { PAGE_STATUSES } from '~/lib/pages.ts';
import type { Website, Outputs } from '~/lib/types.ts';
import { useT } from '~/i18n/i18n.ts';
import { useCrud } from '~/lib/useCrud.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { PagesSelectionBar } from './PagesSelectionBar.tsx';
import { usePages } from './usePages.ts';

type PageRow = Outputs['pages']['list']['pages'][number];

/** What the bar narrows pages by, the API applying each (`pages.list`), and the language read. */
const fieldsOf = (website: Website | undefined): ListField[] => [
  { path: 'subject.name', label: 'Name', type: 'text', icon: IconLetterCase },
  { path: 'subject.slug', label: 'Address', type: 'text', icon: IconLink },
  {
    path: 'subject.status',
    label: 'Status',
    type: 'select',
    icon: IconCircleDashed,
    options: PAGE_STATUSES.map((value) => ({ value, label: humanize(value) })),
  },
  { path: 'subject.createdBy', label: 'Created by', type: 'member', icon: IconUser },
  { path: 'subject.updatedAt', label: 'Updated', type: 'date', icon: IconCalendar },
  ...languageField(website),
];

const usePageColumns = (): {
  columns: RecordTableColumnDef<PageRow>[];
  rowMenu: (row: PageRow) => Menu;
} => {
  const t = useT();
  const navigate = useNavigate();
  const { can } = useAccess();
  const crud = useCrud(orpc.pages.key());
  const update = useMutation(orpc.pages.update.mutationOptions(crud));
  const remove = useMutation(orpc.pages.remove.mutationOptions(crud));
  const editorOf = (page: PageRow) => websitePath(page.websiteId, `pages/detail/${page.id}`);

  const actions = (page: PageRow): RowAction[] =>
    can('website.manage')
      ? [
          { label: 'Edit', icon: IconPencil, onClick: () => void navigate(editorOf(page)) },
          {
            label: page.status === 'published' ? 'Move to draft' : 'Publish',
            icon: IconToggleLeft,
            onClick: () =>
              update.mutate({
                id: page.id,
                status: page.status === 'published' ? 'draft' : 'published',
              }),
          },
          // The Trash gives it back for 30 days, so moving it there asks nothing.
          {
            label: 'Move to trash',
            icon: IconTrash,
            destructive: true,
            onClick: () => remove.mutate({ id: page.id }),
          },
        ]
      : [];

  return {
    rowMenu: (page) => ({ name: page.name, actions: actions(page) }),
    columns: [
      RecordTable.checkboxColumnOf<PageRow>(),
      MORE_COLUMN,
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
            <EditingBy userId={row.original.editingBy} />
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
        id: 'status',
        header: head(IconCircleDashed, 'Status'),
        size: 120,
        cell: ({ row }) => (
          <RecordTableInlineCell>
            <StatusBadge status={row.original.status} />
          </RecordTableInlineCell>
        ),
      },
      {
        id: 'updatedAt',
        header: head(IconCalendar, 'Updated'),
        size: 160,
        cell: ({ row }) => <DateCell value={row.original.updatedAt} />,
      },
    ],
  };
};

/** `cms/:websiteId/pages`: the website's fixed pages, such as About. */
export const PagesPage = () => {
  const t = useT();
  const { can } = useAccess();
  const { websiteId, website } = useWebsite();
  const list = usePages(websiteId);
  const { columns, rowMenu } = usePageColumns();
  const navigate = useNavigate();

  return (
    <ContentPage
      icon={IconFileText}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Pages' },
      ]}
      filters={
        <ListBar id="pages" allLabel="All pages" fields={fieldsOf(website)} total={list.total} />
      }
      actions={
        can('website.manage') && (
          <Button render={<Link to={websitePath(websiteId, 'pages/detail')} />}>
            <IconPlus />
            {t('New page')}
          </Button>
        )
      }
    >
      <ListTable
        tableId="pages"
        columns={columns}
        rowMenu={rowMenu}
        rows={list.pages}
        loading={list.loading}
        error={list.error}
        hasNextPage={list.hasNextPage}
        onFetchMore={list.fetchMore}
        stickyColumns={['checkbox', 'more', 'name']}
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
      >
        <PagesSelectionBar websiteId={websiteId} pages={list.pages} />
      </ListTable>
    </ContentPage>
  );
};
