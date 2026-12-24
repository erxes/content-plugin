import { memberQueries } from '@erxes/core-contract/client';
import {
  IconArrowBackUp,
  IconCalendarX,
  IconCircleDashed,
  IconLetterCase,
  IconTrash,
  IconTrashX,
  IconUser,
  IconUserX,
} from '@tabler/icons-react';
import {
  MemberLink,
  RecordTable,
  type RecordTableColumnDef,
  RecordTableInlineCell,
} from 'erxes-ui';
import { ContentPage } from '~/components/ContentPage.tsx';
import { ListBar, type ListField } from '~/components/list/ListBar.tsx';
import { ListTable, useSelectedRows } from '~/components/list/ListTable.tsx';
import { DateCell, head } from '~/components/list/cells.tsx';
import { type Menu, MORE_COLUMN } from '~/components/list/RowMenu.tsx';
import { type BulkAction, SelectionBar } from '~/components/list/SelectionBar.tsx';
import { PostAuthor } from '~/components/PostAuthor.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import type { PostRow } from './postColumns.tsx';
import { usePostFields } from './postFields.ts';
import { usePostActions } from './usePostActions.ts';
import { usePosts } from './usePosts.ts';

type Actions = ReturnType<typeof usePostActions>;

/** What the Trash narrows by besides the posts' own fields: when and by whom they were moved. */
const TRASH_FIELDS: ListField[] = [
  { path: 'subject.deletedAt', label: 'Moved to trash', type: 'date', icon: IconCalendarX },
  { path: 'subject.deletedBy', label: 'Moved by', type: 'member', icon: IconUserX },
];

const TitleCell = ({ post }: { post: PostRow }) => {
  const t = useT();

  // A post in the Trash has no editor to open: it comes back to be edited.
  return <span className="truncate px-2">{post.title || t('Untitled')}</span>;
};

/** The Trash's table: select, actions, title, status, author, and when and by whom it was moved. */
const useTrashColumns = (actions: Actions) => ({
  rowMenu: (post: PostRow): Menu => ({
    name: post.title,
    actions: [
      {
        label: 'Restore',
        icon: IconArrowBackUp,
        onClick: () => void actions.restore([post.id]),
      },
      {
        label: 'Delete forever',
        icon: IconTrashX,
        onClick: () => actions.deleteForever(post),
        destructive: true,
      },
    ],
  }),
  columns: [
    RecordTable.checkboxColumnOf<PostRow>(),
    MORE_COLUMN,
    {
      id: 'title',
      header: head(IconLetterCase, 'Title'),
      size: 360,
      cell: ({ row }) => <TitleCell post={row.original} />,
    },
    {
      id: 'status',
      header: head(IconCircleDashed, 'Status'),
      size: 140,
      cell: ({ row }) => (
        <RecordTableInlineCell>
          <StatusBadge status={row.original.status} />
        </RecordTableInlineCell>
      ),
    },
    {
      id: 'author',
      header: head(IconUser, 'Author'),
      size: 200,
      cell: ({ row }) => (
        <RecordTableInlineCell>
          <PostAuthor post={row.original} />
        </RecordTableInlineCell>
      ),
    },
    {
      id: 'deletedAt',
      header: head(IconCalendarX, 'Moved to trash'),
      size: 170,
      cell: ({ row }) => <DateCell value={row.original.deletedAt} />,
    },
    {
      id: 'deletedBy',
      header: head(IconUserX, 'Moved by'),
      size: 200,
      cell: ({ row }) => (
        <RecordTableInlineCell>
          {row.original.deletedBy && (
            <MemberLink memberId={row.original.deletedBy} members={memberQueries} />
          )}
        </RecordTableInlineCell>
      ),
    },
  ] satisfies RecordTableColumnDef<PostRow>[],
});

const TrashSelectionBar = ({ posts, actions }: { posts: PostRow[]; actions: Actions }) => {
  const ids = useSelectedRows(posts).map((post) => post.id);

  const bulk: BulkAction[] = [
    { label: 'Restore', icon: IconArrowBackUp, run: actions.restore },
    {
      label: 'Delete forever',
      icon: IconTrashX,
      run: actions.deleteManyForever,
      destructive: true,
    },
  ];

  return <SelectionBar ids={ids} actions={bulk} />;
};

/**
 * `cms/:websiteId/trash/posts`: the posts members moved to the Trash, newest first. They are gone from
 * the website and every other list until restored; 30 days on they are deleted forever.
 */
export const TrashPage = () => {
  const { websiteId, website } = useWebsite();
  const fields = [...usePostFields(websiteId, website), ...TRASH_FIELDS];

  const list = usePosts(websiteId, {
    trashed: true,
    paging: website?.postListPaging,
    pageSize: website?.postListPerPage,
  });

  const actions = usePostActions(websiteId);
  const { columns, rowMenu } = useTrashColumns(actions);

  return (
    <ContentPage
      icon={IconTrash}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Trash', to: websitePath(websiteId, 'trash/posts') },
        { label: 'Posts' },
      ]}
      filters={
        <ListBar
          id="posts"
          allLabel="Trash"
          fields={fields}
          total={list.total}
          language={{ website, shown: list.language }}
        />
      }
    >
      <ListTable
        tableId="posts-trash"
        columns={columns}
        rowMenu={rowMenu}
        rows={list.posts}
        loading={list.loading}
        error={list.error}
        hasNextPage={list.hasNextPage}
        onFetchMore={list.fetchMore}
        pager={list.pager && { ...list.pager, total: list.total ?? 0 }}
        stickyColumns={['checkbox', 'more', 'title']}
        empty={{
          icon: IconTrash,
          title: 'The trash is empty',
          description:
            'Posts moved to the trash wait here for 30 days, to be restored or deleted forever.',
        }}
      >
        <TrashSelectionBar posts={list.posts} actions={actions} />
      </ListTable>
    </ContentPage>
  );
};
