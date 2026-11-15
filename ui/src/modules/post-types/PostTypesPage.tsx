import {
  IconCircleDashed,
  IconCode,
  IconLayoutList,
  IconLetterCase,
  IconPencil,
  IconPlus,
  IconTrash,
} from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, type RecordTableColumnDef, RecordTableInlineCell } from 'erxes-ui';
import { ContentPage } from '~/components/ContentPage.tsx';
import { useSheetParam } from '~/components/FormSheet.tsx';
import { CodeCell, head, NameCell } from '~/components/list/cells.tsx';
import {
  ListFilter,
  matchesSearch,
  useFiltered,
  useSearchParam,
} from '~/components/list/ListFilter.tsx';
import { RecordList } from '~/components/list/RecordList.tsx';
import { moreColumn } from '~/components/list/RowMenu.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useCrud } from '~/lib/useCrud.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { type PostType, PostTypeSheet } from './PostTypeSheet.tsx';

const usePostTypeColumns = (): RecordTableColumnDef<PostType>[] => {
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
      header: head(IconLetterCase, 'Name'),
      size: 280,
      cell: ({ row }) => (
        <NameCell onClick={() => edit.open(row.original.id)}>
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
  const filtered = useFiltered();

  return (
    <ContentPage
      icon={IconLayoutList}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Post types' },
      ]}
      filters={<ListFilter id="post-types" fields={[]} total={types.length} />}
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
        filtered={filtered}
        empty={{
          icon: IconLayoutList,
          title: 'No post types yet',
          description: 'Add one for posts that are not articles, such as events or jobs.',
          action: { label: 'New post type', icon: IconPlus, onClick: () => edit.open() },
        }}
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
