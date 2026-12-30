import {
  IconCalendar,
  IconCircleDashed,
  IconCode,
  IconLayoutList,
  IconLetterCase,
  IconPencil,
  IconPlus,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  type RecordTableColumnDef,
  RecordTableInlineCell,
  useOpenRecord,
  useListFilterParams,
} from 'erxes-ui';
import { ContentPage } from '~/components/ContentPage.tsx';
import { CodeCell, head, NameCell } from '~/components/list/cells.tsx';
import { ListBar, type ListField } from '~/components/list/ListBar.tsx';
import { ListTable } from '~/components/list/ListTable.tsx';
import { type Menu, MORE_COLUMN } from '~/components/list/RowMenu.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useAccess } from '~/lib/access.tsx';
import { useT } from '~/i18n/i18n.ts';
import { POST_KIND_TYPE } from '~/lib/records.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { type PostType, usePostTypeActions } from './PostTypePanel.tsx';

/** What the bar narrows post types by; the API applies each (`postTypes.list`). */
const FIELDS: ListField[] = [
  { path: 'subject.label', label: 'Name', type: 'text', icon: IconLetterCase },
  { path: 'subject.code', label: 'Code', type: 'text', icon: IconCode },
  { path: 'subject.isActive', label: 'Active', type: 'boolean', icon: IconCircleDashed },
  { path: 'subject.createdAt', label: 'Created', type: 'date', icon: IconCalendar },
];

const recordOf = ({ id }: PostType) => ({ contentType: POST_KIND_TYPE, contentId: id });

const usePostTypeColumns = (): {
  columns: RecordTableColumnDef<PostType>[];
  rowMenu: (row: PostType) => Menu;
} => {
  const { open } = useOpenRecord();
  const actions = usePostTypeActions();

  return {
    rowMenu: (type) => ({
      name: type.label,
      actions: [
        { label: 'Open', icon: IconPencil, onClick: () => open(recordOf(type)) },
        ...actions(type),
      ],
    }),
    columns: [
      MORE_COLUMN,
      {
        id: 'name',
        header: head(IconLetterCase, 'Name'),
        size: 280,
        cell: ({ row }) => (
          <NameCell record={recordOf(row.original)}>
            <span className="truncate">{row.original.pluralLabel}</span>
          </NameCell>
        ),
      },
      {
        id: 'code',
        header: head(IconCode, 'Code'),
        size: 200,
        cell: ({ row }) => <CodeCell>{row.original.code}</CodeCell>,
      },
      {
        id: 'status',
        header: head(IconCircleDashed, 'Status'),
        size: 120,
        cell: ({ row }) => (
          <RecordTableInlineCell>
            <StatusBadge status={row.original.isActive ? 'active' : 'inactive'} />
          </RecordTableInlineCell>
        ),
      },
    ],
  };
};

/** `cms/:websiteId/settings/post-types`: kinds of posts beyond the plain post, such as events. */
export const PostTypesPage = () => {
  const t = useT();
  const { can } = useAccess();
  const { openNew } = useOpenRecord();
  const { websiteId, website } = useWebsite();
  const { filter, search } = useListFilterParams();

  const {
    data = [],
    isPending,
    error,
  } = useQuery(orpc.postTypes.list.queryOptions({ input: { websiteId, search, filter } }));

  const { columns, rowMenu } = usePostTypeColumns();
  const add = () => openNew(POST_KIND_TYPE, { websiteId });

  return (
    <ContentPage
      icon={IconLayoutList}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Settings', to: websitePath(websiteId, 'settings') },
        { label: 'Post types' },
      ]}
      filters={
        <ListBar
          id="post-types"
          allLabel="All post types"
          fields={FIELDS}
          total={isPending ? undefined : data.length}
        />
      }
      actions={
        can('website.manage') && (
          <Button onClick={add}>
            <IconPlus />
            {t('New post type')}
          </Button>
        )
      }
    >
      <ListTable
        tableId="post_types"
        columns={columns}
        rowMenu={rowMenu}
        rows={data}
        loading={isPending}
        error={error}
        empty={{
          icon: IconLayoutList,
          title: 'No post types yet',
          description: 'Add one for posts that are not articles, such as events or jobs.',
          action: can('website.manage') && { label: 'New post type', icon: IconPlus, onClick: add },
        }}
      />
    </ContentPage>
  );
};
