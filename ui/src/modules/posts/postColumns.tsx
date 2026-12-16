import {
  IconArchive,
  IconCalendar,
  IconCalendarCheck,
  IconCircleDashed,
  IconCopy,
  IconEdit,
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
  RecordTable,
  type RecordTableColumnDef,
  RecordTableInlineCell,
  useOpenRecord,
} from 'erxes-ui';
import { Link, useNavigate } from 'react-router-dom';
import { DateCell, head } from '~/components/list/cells.tsx';
import { EditingBy } from '~/components/locks/EditingBy.tsx';
import { PostAuthor } from '~/components/PostAuthor.tsx';
import { type Menu, MORE_COLUMN, type RowAction } from '~/components/list/RowMenu.tsx';
import { useAccess } from '~/lib/access.tsx';
import { useT } from '~/i18n/i18n.ts';
import { POST_TYPE } from '~/lib/records.ts';
import type { Outputs } from '~/lib/types.ts';
import { websitePath } from '~/lib/website.ts';
import { StageBadge } from '@/reviews/StageBadge.tsx';
import type { usePostActions } from './usePostActions.ts';

export type PostRow = Outputs['posts']['list']['posts'][number];

const useRowActions = (actions: ReturnType<typeof usePostActions>) => {
  const { can } = useAccess();
  const { open } = useOpenRecord();
  const navigate = useNavigate();

  return (post: PostRow): RowAction[] => {
    // A deleted post, listed by its stage, is restored or deleted for good in the Trash.
    if (post.deletedAt) {
      return [
        {
          label: 'Open the Trash',
          icon: IconTrash,
          onClick: () => void navigate(websitePath(post.websiteId, 'trash/posts')),
        },
      ];
    }

    const rows: (RowAction | false)[] = [
      {
        label: 'Quick edit',
        icon: IconEdit,
        onClick: () => open({ contentType: POST_TYPE, contentId: post.id }),
      },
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
        label: 'Move to trash',
        icon: IconTrash,
        onClick: () => actions.trash(post),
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
      render={
        <Link
          to={websitePath(
            post.websiteId,
            post.deletedAt ? 'trash/posts' : `posts/detail/${post.id}`,
          )}
        />
      }
    >
      {post.featured && <IconStarFilled className="text-warning" />}
      <span className="truncate">{post.title || t('Untitled')}</span>
      {!post.translated && (
        <span className="text-xs text-muted-foreground">{t('not translated')}</span>
      )}
      <EditingBy userId={post.editingBy} />
    </Button>
  );
};

/** The posts table: select, actions, title, status, type, author and dates. */
export const usePostColumns = (
  actions: ReturnType<typeof usePostActions>,
  typeLabels: Map<string, string>,
): { columns: RecordTableColumnDef<PostRow>[]; rowMenu: (row: PostRow) => Menu } => {
  const t = useT();
  const rowActions = useRowActions(actions);

  return {
    rowMenu: (post) => ({ name: post.title, actions: rowActions(post) }),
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
        size: 220,
        cell: ({ row }) => (
          <RecordTableInlineCell>
            <StageBadge stage={row.original.stage} reviewerId={row.original.reviewerId} />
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
            <PostAuthor post={row.original} />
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
    ],
  };
};
