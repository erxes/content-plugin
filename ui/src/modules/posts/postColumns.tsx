import {
  IconArchive,
  IconCalendar,
  IconCalendarCheck,
  IconCalendarPlus,
  IconCategory,
  IconCircleDashed,
  IconCopy,
  IconEdit,
  IconEye,
  IconLetterCase,
  IconSend,
  IconStar,
  IconStarFilled,
  IconTrash,
  IconUser,
} from '@tabler/icons-react';
import {
  Badge,
  Button,
  RecordTable,
  type RecordTableColumnDef,
  RecordTableInlineCell,
  useFormat,
  useOpenRecord,
} from 'erxes-ui';
import { Link, useNavigate } from 'react-router-dom';
import { DateCell, FigureCell, head } from '~/components/list/cells.tsx';
import { EditingBy } from '~/components/locks/EditingBy.tsx';
import { PostAuthor } from '~/components/PostAuthor.tsx';
import { type Menu, MORE_COLUMN, type RowAction } from '~/components/list/RowMenu.tsx';
import { useAccess } from '~/lib/access.tsx';
import { useT } from '~/i18n/i18n.ts';
import { POST_TYPE } from '~/lib/records.ts';
import type { Outputs } from '~/lib/types.ts';
import { useNewsroom, websitePath } from '~/lib/website.ts';
import { StageBadge } from '@/reviews/StageBadge.tsx';
import { PostPublicUrlButton } from './PostPublicUrlButton.tsx';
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

/** The post's categories by name; one the member can't see, or in the Trash, is left out. */
const CategoriesCell = ({ names }: { names: string[] }) => (
  <span className="flex min-w-0 gap-1 overflow-hidden px-2" title={names.join(', ')}>
    {names.map((name) => (
      <Badge key={name} variant="secondary" className="shrink-0">
        {name}
      </Badge>
    ))}
  </span>
);

const OpenLabel = () => <span className="sr-only">{useT()('Open on the website')}</span>;

/** Each published post's Open on site button, just before its title, for the address in `language`. */
const openColumn = (language: string | undefined): RecordTableColumnDef<PostRow> => ({
  id: 'open',
  // The table calls a header as a function, so its hooks live in a component of their own.
  header: () => <OpenLabel />,
  size: 33,
  cell: ({ row }) => (
    <div className="flex justify-center">
      <PostPublicUrlButton
        url={row.original.publicUrl}
        postId={row.original.id}
        language={language}
        compact
      />
    </div>
  ),
});

/** The rows' language, and the website's addresses, if it has any yet, to open them at. */
type PostSite = {
  language: string | undefined;
  website: { publicUrl: string; previewUrl: string } | undefined;
};

/** Select, the row's menu and, when the website has an address, its Open on site button. */
const leadColumns = ({ language, website }: PostSite): RecordTableColumnDef<PostRow>[] => [
  RecordTable.checkboxColumnOf<PostRow>(),
  MORE_COLUMN,
  ...(website?.publicUrl.trim() || website?.previewUrl.trim() ? [openColumn(language)] : []),
];

/**
 * The posts table: select, actions, the post on the website (in `site.language`, the one the rows
 * are read in, and only when the website has an address), title, status, categories, author, views
 * and dates.
 */
export const usePostColumns = (
  actions: ReturnType<typeof usePostActions>,
  categoryNames: Map<string, string>,
  site: PostSite,
): { columns: RecordTableColumnDef<PostRow>[]; rowMenu: (row: PostRow) => Menu } => {
  const format = useFormat();
  const newsroom = useNewsroom();
  const rowActions = useRowActions(actions);

  return {
    rowMenu: (post) => ({ name: post.title, actions: rowActions(post) }),
    columns: [
      ...leadColumns(site),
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
            <StageBadge
              stage={row.original.stage}
              reviewerId={row.original.reviewerId}
              newsroom={newsroom}
            />
          </RecordTableInlineCell>
        ),
      },
      {
        id: 'categories',
        header: head(IconCategory, 'Categories'),
        size: 220,
        cell: ({ row }) => (
          <CategoriesCell
            names={row.original.categoryIds.flatMap((id) => categoryNames.get(id) ?? [])}
          />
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
        id: 'views',
        header: head(IconEye, 'Views'),
        size: 110,
        cell: ({ row }) => <FigureCell value={format.number(row.original.viewCount)} />,
      },
      {
        id: 'publishedAt',
        header: head(IconCalendarCheck, 'Published'),
        size: 160,
        cell: ({ row }) => <DateCell value={row.original.publishedAt} />,
      },
      {
        id: 'createdAt',
        header: head(IconCalendarPlus, 'Created'),
        size: 160,
        cell: ({ row }) => <DateCell value={row.original.createdAt} />,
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
