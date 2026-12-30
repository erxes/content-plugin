import {
  IconAlertOctagon,
  IconCalendar,
  IconCheck,
  IconCircleDashed,
  IconMessage,
  IconMessageReply,
  IconNews,
  IconTrash,
  IconUser,
} from '@tabler/icons-react';
import { useInfiniteQuery } from '@tanstack/react-query';
import {
  RecordTable,
  type RecordTableColumnDef,
  RecordTableInlineCell,
  useListFilterParams,
} from 'erxes-ui';
import { useState } from 'react';
import { ContentPage } from '~/components/ContentPage.tsx';
import { DateCell, head, NameCell } from '~/components/list/cells.tsx';
import { ListBar, type ListField } from '~/components/list/ListBar.tsx';
import { ListTable, nextPage, useSelectedRows } from '~/components/list/ListTable.tsx';
import { type Menu, MORE_COLUMN, type RowAction } from '~/components/list/RowMenu.tsx';
import { SelectionBar } from '~/components/list/SelectionBar.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useT } from '~/i18n/i18n.ts';
import { humanize } from '~/lib/format.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { CommentAuthor } from './CommentAuthor.tsx';
import { CommentDialog } from './CommentDialog.tsx';
import { type CommentRow, useCommentActions } from './useComments.ts';

const PER_PAGE = 30;

const STATUSES: CommentRow['status'][] = ['pending', 'approved', 'spam'];

const KINDS: Record<CommentRow['authorKind'], string> = {
  customer: 'Customer',
  guest: 'Visitor',
  member: 'Team member',
};

/** What the bar narrows comments by; the API applies each (`comments.list`). */
const FIELDS: ListField[] = [
  {
    path: 'subject.status',
    label: 'Status',
    type: 'select',
    icon: IconCircleDashed,
    options: STATUSES.map((value) => ({ value, label: humanize(value) })),
  },
  { path: 'subject.postTitle', label: 'Post', type: 'text', icon: IconNews },
  { path: 'subject.content', label: 'Comment', type: 'text', icon: IconMessage },
  {
    path: 'subject.authorKind',
    label: 'Written by',
    type: 'select',
    icon: IconUser,
    options: Object.entries(KINDS).map(([value, label]) => ({ value, label })),
  },
  { path: 'subject.createdAt', label: 'Date', type: 'date', icon: IconCalendar },
];

type Actions = ReturnType<typeof useCommentActions>;

/** The comment as a delete prompt names it. */
const nameOf = (comment: CommentRow) => comment.content.slice(0, 60);

const menuOf = (comment: CommentRow, actions: Actions, open: () => void): RowAction[] => [
  { label: 'Reply', icon: IconMessageReply, onClick: open },
  ...(comment.status === 'approved'
    ? []
    : [
        {
          label: 'Approve',
          icon: IconCheck,
          onClick: () => void actions.setStatus([comment.id], 'approved'),
        },
      ]),
  ...(comment.status === 'spam'
    ? []
    : [
        {
          label: 'Mark as spam',
          icon: IconAlertOctagon,
          onClick: () => void actions.setStatus([comment.id], 'spam'),
        },
      ]),
  {
    label: 'Delete',
    icon: IconTrash,
    destructive: true,
    onClick: () => void actions.remove([comment.id], nameOf(comment)),
  },
];

const columnsOf = (open: (comment: CommentRow) => void): RecordTableColumnDef<CommentRow>[] => [
  RecordTable.checkboxColumnOf<CommentRow>(),
  MORE_COLUMN,
  {
    id: 'content',
    header: head(IconMessage, 'Comment'),
    size: 380,
    cell: ({ row }) => (
      <NameCell onClick={() => open(row.original)}>
        {row.original.parentId && (
          <IconMessageReply className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        )}
        <span className="min-w-0 truncate">{row.original.content}</span>
      </NameCell>
    ),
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
    id: 'author',
    header: head(IconUser, 'Written by'),
    size: 220,
    cell: ({ row }) => (
      <RecordTableInlineCell>
        <CommentAuthor comment={row.original} />
      </RecordTableInlineCell>
    ),
  },
  {
    id: 'post',
    header: head(IconNews, 'Post'),
    size: 260,
    cell: ({ row: { original } }) => (
      <NameCell to={websitePath(original.websiteId, `posts/detail/${original.postId}`)}>
        <span className="min-w-0 truncate">{original.postTitle}</span>
      </NameCell>
    ),
  },
  {
    id: 'createdAt',
    header: head(IconCalendar, 'Date'),
    size: 180,
    cell: ({ row }) => <DateCell value={row.original.createdAt} />,
  },
];

const CommentsSelectionBar = ({ rows, actions }: { rows: CommentRow[]; actions: Actions }) => {
  const t = useT();
  const ids = useSelectedRows(rows).map((row) => row.id);

  return (
    <SelectionBar
      ids={ids}
      actions={[
        {
          label: 'Approve',
          icon: IconCheck,
          run: (selected) => actions.setStatus(selected, 'approved'),
        },
        {
          label: 'Mark as spam',
          icon: IconAlertOctagon,
          run: (selected) => actions.setStatus(selected, 'spam'),
        },
        {
          label: 'Delete',
          icon: IconTrash,
          destructive: true,
          run: (selected) =>
            actions.remove(selected, t('{{total}} comments', { total: selected.length })),
        },
      ]}
    />
  );
};

/** `cms/:websiteId/comments`: what visitors wrote on the posts, newest first, to approve or answer. */
export const CommentsPage = () => {
  const { websiteId, website } = useWebsite();
  const { filter, search } = useListFilterParams();
  const [shown, setShown] = useState<CommentRow | null>(null);
  const actions = useCommentActions();

  const query = useInfiniteQuery(
    orpc.comments.list.infiniteOptions({
      input: (page: number) => ({ websiteId, page, perPage: PER_PAGE, search, filter }),
      initialPageParam: 1,
      getNextPageParam: nextPage(PER_PAGE),
    }),
  );

  const rows = query.data?.pages.flatMap((page) => page.comments) ?? [];

  const rowMenu = (comment: CommentRow): Menu => ({
    name: nameOf(comment),
    actions: menuOf(comment, actions, () => setShown(comment)),
  });

  return (
    <ContentPage
      icon={IconMessage}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Comments' },
      ]}
      filters={
        <ListBar
          id="comments"
          allLabel="All comments"
          fields={FIELDS}
          total={query.data?.pages[0]?.totalCount}
        />
      }
    >
      <ListTable
        tableId="comments"
        columns={columnsOf(setShown)}
        rowMenu={rowMenu}
        rows={rows}
        loading={query.isPending}
        error={query.error}
        hasNextPage={query.hasNextPage}
        onFetchMore={() => void query.fetchNextPage()}
        stickyColumns={['checkbox', 'more', 'content']}
        empty={{
          icon: IconMessage,
          title: 'No comments yet',
          description: 'What visitors write on your posts waits here for you to approve.',
        }}
      >
        <CommentsSelectionBar rows={rows} actions={actions} />
      </ListTable>
      {shown && (
        <CommentDialog
          key={shown.id}
          comment={shown}
          actions={actions}
          onClose={() => setShown(null)}
        />
      )}
    </ContentPage>
  );
};
