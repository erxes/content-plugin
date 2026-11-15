import { IconLayoutList, IconPencil, IconPlus, IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, type RecordTableColumnDef, RecordTableInlineCell } from 'erxes-ui';
import { ContentPage } from '../../components/ContentPage.tsx';
import { useSheetParam } from '../../components/FormSheet.tsx';
import { CodeCell, NameCell } from '../../components/list/cells.tsx';
import { ListFilter, matchesSearch, useSearchParam } from '../../components/list/ListFilter.tsx';
import { RecordList } from '../../components/list/RecordList.tsx';
import { moreColumn } from '../../components/list/RowMenu.tsx';
import { StatusBadge } from '../../components/StatusBadge.tsx';
import { useT } from '../../lib/i18n.ts';
import { useCrud } from '../../lib/useCrud.ts';
import { useWebsite, websitePath } from '../../lib/website.ts';
import { orpc } from '../../orpc.ts';
import { type PostType, PostTypeSheet } from './PostTypeSheet.tsx';

const usePostTypeColumns = (): RecordTableColumnDef<PostType>[] => {
  const t = useT();
  const edit = useSheetParam('type');
  const crud = useCrud(orpc.postTypes.key());
  const remove = useMutation(orpc.postTypes.remove.mutationOptions(crud));

  return [
    moreColumn<PostType>((type) => ({
      name: type.label,
      actions: [
        { label: 'Edit', icon: IconPencil, onClick: () => edit.open(type.id) },
        {
          label: 'Delete',
          icon: IconTrash,
          destructive: true,
          onClick: () =>
            void crud.confirmDelete(type.label).then(() => remove.mutate({ id: type.id })),
        },
      ],
    })),
    {
      id: 'name',
      header: t('Name'),
      size: 280,
      cell: ({ row }) => (
        <NameCell onClick={() => edit.open(row.original.id)}>
          <span className="truncate">{row.original.pluralLabel}</span>
        </NameCell>
      ),
    },
    {
      id: 'code',
      header: t('Code'),
      size: 200,
      cell: ({ row }) => <CodeCell>{row.original.code}</CodeCell>,
    },
    {
      id: 'status',
      header: t('Status'),
      size: 120,
      cell: ({ row }) => (
        <RecordTableInlineCell>
          <StatusBadge status={row.original.isActive ? 'active' : 'inactive'} />
        </RecordTableInlineCell>
      ),
    },
  ];
};

/** `cms/:websiteId/custom-types`: kinds of posts beyond the plain post, such as events. */
export const PostTypesPage = () => {
  const t = useT();
  const { websiteId, website } = useWebsite();
  const search = useSearchParam();
  const edit = useSheetParam('type');
  const {
    data = [],
    isPending,
    error,
  } = useQuery(orpc.postTypes.list.queryOptions({ input: { websiteId } }));
  const types = data.filter((type) =>
    matchesSearch(search, type.label, type.pluralLabel, type.code),
  );
  const editing = data.find((type) => type.id === edit.openId);
  const columns = usePostTypeColumns();

  return (
    <ContentPage
      icon={IconLayoutList}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Post types' },
      ]}
      filters={<ListFilter id="post-types" fields={[]} />}
      actions={
        <Button onClick={() => edit.open()}>
          <IconPlus />
          {t('New post type')}
        </Button>
      }
    >
      <RecordList
        tableId="post_types"
        columns={columns}
        rows={types}
        loading={isPending}
        error={error}
        empty={data.length ? 'No post types found' : 'No post types yet'}
        emptyHint={
          data.length
            ? undefined
            : 'Add one for posts that are not articles, such as events or jobs.'
        }
      />
      <PostTypeSheet
        websiteId={websiteId}
        open={edit.isNew || Boolean(editing)}
        type={editing}
        onClose={edit.close}
      />
    </ContentPage>
  );
};
