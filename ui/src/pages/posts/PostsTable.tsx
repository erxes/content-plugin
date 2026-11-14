import {
  IconArchive,
  IconCopy,
  IconSend,
  IconStar,
  IconStarFilled,
  IconTrash,
} from '@tabler/icons-react';
import { Checkbox } from 'erxes-ui';
import { type Column, DataTable } from '../../components/DataTable.tsx';
import { type RowAction, RowMenu, StopRowClick } from '../../components/RowMenu.tsx';
import { StatusBadge } from '../../components/StatusBadge.tsx';
import { useAccess } from '../../lib/access.tsx';
import { dateTime } from '../../lib/format.ts';
import { useT } from '../../lib/i18n.ts';
import { toggle } from '../../lib/posts.ts';
import type { Outputs } from '../../lib/types.ts';
import type { usePostActions } from './usePostActions.ts';

export type PostRow = Outputs['posts']['list']['posts'][number];

const useRowActions = (actions: ReturnType<typeof usePostActions>) => {
  const { can } = useAccess();

  return (post: PostRow): RowAction[] => [
    ...(can('post.edit')
      ? [
          {
            label: post.featured ? 'Unfeature' : 'Feature',
            icon: IconStar,
            onClick: () => actions.toggleFeatured(post),
          },
        ]
      : []),
    ...(can('post.approve') && post.status !== 'published'
      ? [{ label: 'Publish', icon: IconSend, onClick: () => actions.setStatus(post, 'published') }]
      : []),
    ...(can('post.approve') && post.status === 'published'
      ? [
          {
            label: 'Archive',
            icon: IconArchive,
            onClick: () => actions.setStatus(post, 'archived'),
          },
        ]
      : []),
    ...(can('post.publish') || can('post.submit')
      ? [{ label: 'Duplicate', icon: IconCopy, onClick: () => actions.duplicate(post) }]
      : []),
    ...(can('post.delete')
      ? [
          {
            label: 'Delete',
            icon: IconTrash,
            onClick: () => actions.remove(post),
            destructive: true,
          },
        ]
      : []),
  ];
};

interface ColumnContext {
  t: (key: string, values?: Record<string, string | number>) => string;
  posts: PostRow[];
  typeLabels: Map<string, string>;
  selected: string[];
  onSelect: (ids: string[]) => void;
  rowActions: (post: PostRow) => RowAction[];
}

const selectColumn = ({ t, posts, selected, onSelect }: ColumnContext): Column<PostRow> => ({
  key: 'select',
  header: (
    <Checkbox
      aria-label={t('Select all')}
      checked={posts.length > 0 && selected.length === posts.length}
      onCheckedChange={(checked) => onSelect(checked ? posts.map((post) => post.id) : [])}
    />
  ),
  cell: (post) => (
    <StopRowClick>
      <Checkbox
        aria-label={t('Select {{name}}', { name: post.title })}
        checked={selected.includes(post.id)}
        onCheckedChange={() => onSelect(toggle(selected, post.id))}
      />
    </StopRowClick>
  ),
  className: 'w-10',
});

const postColumns = (context: ColumnContext): Column<PostRow>[] => {
  const { t, typeLabels, rowActions } = context;

  return [
    selectColumn(context),
    {
      key: 'more',
      header: '',
      cell: (post) => <RowMenu name={post.title} actions={rowActions(post)} />,
      className: 'w-10',
    },
    {
      key: 'title',
      header: t('Title'),
      cell: (post) => (
        <div className="flex items-center gap-2">
          {post.featured && <IconStarFilled className="size-4 shrink-0 text-amber-500" />}
          <span className="font-medium">{post.title || t('Untitled')}</span>
          {!post.translated && (
            <span className="text-xs text-muted-foreground">{t('not translated')}</span>
          )}
        </div>
      ),
    },
    { key: 'status', header: t('Status'), cell: (post) => <StatusBadge status={post.status} /> },
    {
      key: 'type',
      header: t('Type'),
      cell: (post) => typeLabels.get(post.type) ?? t('Post'),
      hideOnMobile: true,
    },
    {
      key: 'updated',
      header: t('Updated'),
      cell: (post) => dateTime(post.updatedAt),
      className: 'whitespace-nowrap',
      hideOnMobile: true,
    },
  ];
};

/** The posts of one page, with a checkbox per row for bulk delete. */
export const PostsTable = ({
  posts,
  typeLabels,
  selected,
  onSelect,
  onOpen,
  actions,
}: {
  posts: PostRow[];
  typeLabels: Map<string, string>;
  selected: string[];
  onSelect: (ids: string[]) => void;
  onOpen: (post: PostRow) => void;
  actions: ReturnType<typeof usePostActions>;
}) => {
  const t = useT();
  const rowActions = useRowActions(actions);
  const columns = postColumns({ t, posts, typeLabels, selected, onSelect, rowActions });

  return (
    <DataTable columns={columns} rows={posts} rowKey={(post) => post.id} onRowClick={onOpen} />
  );
};
