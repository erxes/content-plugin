import { memberQueries } from '@erxes/core-contract/client';
import {
  IconArchive,
  IconCalendar,
  IconCalendarCheck,
  IconCircleDashed,
  IconCopy,
  IconLayoutList,
  IconLetterCase,
  IconSend,
  IconStar,
  IconStarFilled,
  IconTrash,
  IconUser,
} from '@tabler/icons-react';
import {
  Button,
  MemberInline,
  RecordTable,
  type RecordTableColumnDef,
  RecordTableInlineCell,
} from 'erxes-ui';
import { Link } from 'react-router-dom';
import { DateCell, head } from '~/components/list/cells.tsx';
import { moreColumn, type RowAction } from '~/components/list/RowMenu.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useAccess } from '~/lib/access.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { Outputs } from '~/lib/types.ts';
import { websitePath } from '~/lib/website.ts';
import type { usePostActions } from './usePostActions.ts';

export type PostRow = Outputs['posts']['list']['posts'][number];

const useRowActions = (actions: ReturnType<typeof usePostActions>) => {
  const { can } = useAccess();

  return (post: PostRow): RowAction[] => {
    const rows: (RowAction | false)[] = [
      can('post.edit') && {
        label: post.featured ? 'Unfeature' : 'Feature',
        icon: IconStar,
        onClick: () => actions.toggleFeatured(post),
      },
      can('post.approve') &&
        post.status !== 'published' && {
          label: 'Publish',
          icon: IconSend,
          onClick: () => void actions.setStatus([post.id], 'published'),
        },
      can('post.approve') &&
        post.status === 'published' && {
          label: 'Archive',
          icon: IconArchive,
          onClick: () => void actions.setStatus([post.id], 'archived'),
        },
      (can('post.publish') || can('post.submit')) && {
        label: 'Duplicate',
        icon: IconCopy,
        onClick: () => actions.duplicate(post),
      },
      can('post.delete') && {
        label: 'Delete',
        icon: IconTrash,
        onClick: () => actions.remove(post),
        destructive: true,
      },
    ];

    return rows.filter((row) => row !== false);
  };
};

const TitleCell = ({ post }: { post: PostRow }) => {
  const t = useT();

  return (
    <Button
      variant="ghost"
      className="w-full justify-start"
      render={<Link to={websitePath(post.websiteId, `posts/detail/${post.id}`)} />}
    >
      {post.featured && <IconStarFilled className="text-warning" />}
      <span className="truncate">{post.title || t('Untitled')}</span>
      {!post.translated && (
        <span className="text-xs text-muted-foreground">{t('not translated')}</span>
      )}
    </Button>
  );
};

/** The posts table: select, actions, title, status, type, author and dates. */
export const usePostColumns = (
  actions: ReturnType<typeof usePostActions>,
  typeLabels: Map<string, string>,
): RecordTableColumnDef<PostRow>[] => {
  const t = useT();
  const rowActions = useRowActions(actions);

  return [
    RecordTable.checkboxColumnOf<PostRow>(),
    moreColumn<PostRow>((post) => ({ name: post.title, actions: rowActions(post) })),
    {
      id: 'title',
      header: head(IconLetterCase, 'Title'),
      size: 360,
      cell: ({ row }) => <TitleCell post={row.original} />,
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
      id: 'type',
      header: head(IconLayoutList, 'Type'),
      size: 140,
      cell: ({ row }) => (
        <span className="truncate px-2">{typeLabels.get(row.original.type) ?? t('Post')}</span>
      ),
    },
    {
      id: 'author',
      header: head(IconUser, 'Author'),
      size: 200,
      cell: ({ row }) => (
        <RecordTableInlineCell>
          {row.original.authorKind === 'member' ? (
            <MemberInline memberId={row.original.authorId} members={memberQueries} />
          ) : (
            t(row.original.authorKind === 'customer' ? 'Customer' : 'Website')
          )}
        </RecordTableInlineCell>
      ),
    },
    {
      id: 'publishedAt',
      header: head(IconCalendarCheck, 'Published'),
      size: 160,
      cell: ({ row }) => <DateCell value={row.original.publishedAt} />,
    },
    {
      id: 'updatedAt',
      header: head(IconCalendar, 'Updated'),
      size: 160,
      cell: ({ row }) => <DateCell value={row.original.updatedAt} />,
    },
  ];
};
