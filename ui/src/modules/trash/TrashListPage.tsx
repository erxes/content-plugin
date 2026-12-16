import { memberQueries } from '@erxes/core-contract/client';
import {
  IconArrowBackUp,
  IconCalendarX,
  IconLetterCase,
  IconTrash,
  IconTrashX,
  IconUserX,
} from '@tabler/icons-react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  MemberLink,
  RecordTable,
  type RecordTableColumnDef,
  RecordTableInlineCell,
  useConfirm,
  useListFilterParams,
  useToast,
} from 'erxes-ui';
import { ContentPage } from '~/components/ContentPage.tsx';
import { DateCell, head } from '~/components/list/cells.tsx';
import { ListBar } from '~/components/list/ListBar.tsx';
import { ListTable, nextPage, useSelectedRows } from '~/components/list/ListTable.tsx';
import { type Menu, MORE_COLUMN } from '~/components/list/RowMenu.tsx';
import { type BulkAction, SelectionBar } from '~/components/list/SelectionBar.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useErrorToast } from '~/lib/errors.ts';
import type { Outputs } from '~/lib/types.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { TRASH_LISTS, type TrashKind } from './kinds.ts';

type TrashRow = Outputs['trash']['list']['items'][number];

const PER_PAGE = 50;

/** Each kind's own lists, which change when one of it leaves or comes back. */
const KEYS = {
  page: orpc.pages.key(),
  category: orpc.categories.key(),
  tag: orpc.tags.key(),
  menuItem: orpc.menus.key(),
} satisfies Record<TrashKind, readonly unknown[]>;

/** Restore, and delete forever after asking; each refreshes the Trash and the kind's lists. */
const useTrashActions = (kind: TrashKind) => {
  const t = useT();
  const queryClient = useQueryClient();
  const { confirm } = useConfirm();
  const { toast } = useToast();
  const onError = useErrorToast();

  const onSuccess = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: orpc.trash.key() }),
      queryClient.invalidateQueries({ queryKey: KEYS[kind] }),
    ]);

  const restore = useMutation(orpc.trash.restore.mutationOptions({ onError, onSuccess }));
  const purge = useMutation(orpc.trash.purge.mutationOptions({ onError, onSuccess }));

  return {
    /** `name` names the one being restored, from its row. */
    restore: async (ids: string[], name?: string) => {
      const { ids: restored } = await restore.mutateAsync({ kind, ids });

      toast({
        title:
          name && restored.length === 1
            ? t('Restored “{{name}}”', { name })
            : t('Restored {{total}}', { total: restored.length }),
      });
    },
    /** `name` names the one being deleted, from its row. */
    purge: async (ids: string[], name?: string) => {
      await confirm({
        message: name
          ? t('Delete “{{name}}” forever?', { name })
          : t('Delete {{total}} forever?', { total: ids.length }),
        options: {
          description: t('Their translations go too. This cannot be undone.'),
          okLabel: t('Delete forever'),
          variants: { ok: 'destructive' },
        },
      });

      await purge.mutateAsync({ kind, ids });
    },
  };
};

type Actions = ReturnType<typeof useTrashActions>;

const useColumns = (actions: Actions) => ({
  rowMenu: (row: TrashRow): Menu => ({
    name: row.name,
    actions: [
      {
        label: 'Restore',
        icon: IconArrowBackUp,
        onClick: () => void actions.restore([row.id], row.name),
      },
      {
        label: 'Delete forever',
        icon: IconTrashX,
        onClick: () => void actions.purge([row.id], row.name),
        destructive: true,
      },
    ],
  }),
  columns: [
    RecordTable.checkboxColumnOf<TrashRow>(),
    MORE_COLUMN,
    {
      id: 'name',
      header: head(IconLetterCase, 'Name'),
      size: 360,
      cell: ({ row }) => <span className="truncate px-2">{row.original.name}</span>,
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
  ] satisfies RecordTableColumnDef<TrashRow>[],
});

const TrashSelectionBar = ({ rows, actions }: { rows: TrashRow[]; actions: Actions }) => {
  const ids = useSelectedRows(rows).map((row) => row.id);

  const bulk: BulkAction[] = [
    { label: 'Restore', icon: IconArrowBackUp, run: (selected) => actions.restore(selected) },
    {
      label: 'Delete forever',
      icon: IconTrashX,
      run: (selected) => actions.purge(selected),
      destructive: true,
    },
  ];

  return <SelectionBar ids={ids} actions={bulk} />;
};

/**
 * One kind's Trash: what members moved there, newest first, gone from the website and every
 * other list until restored; 30 days on it is deleted forever.
 */
const TrashList = ({ kind }: { kind: TrashKind }) => {
  const { websiteId, website } = useWebsite();
  const { search } = useListFilterParams();
  const actions = useTrashActions(kind);
  const { columns, rowMenu } = useColumns(actions);
  const name = TRASH_LISTS.find((list) => list.kind === kind)?.name ?? 'Trash';

  const query = useInfiniteQuery(
    orpc.trash.list.infiniteOptions({
      input: (page: number) => ({ websiteId, kind, page, perPage: PER_PAGE, search }),
      initialPageParam: 1,
      getNextPageParam: nextPage(PER_PAGE),
    }),
  );

  const rows = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <ContentPage
      icon={IconTrash}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Trash', to: websitePath(websiteId, 'trash/posts') },
        { label: name },
      ]}
      filters={
        <ListBar id="trash" allLabel={name} fields={[]} total={query.data?.pages[0]?.totalCount} />
      }
    >
      <ListTable
        tableId={`trash-${kind}`}
        columns={columns}
        rowMenu={rowMenu}
        rows={rows}
        loading={query.isPending}
        error={query.error}
        hasNextPage={query.hasNextPage}
        onFetchMore={() => void query.fetchNextPage()}
        stickyColumns={['checkbox', 'more', 'name']}
        empty={{
          icon: IconTrash,
          title: 'The trash is empty',
          description:
            'What is moved to the trash waits here for 30 days, to be restored or deleted forever.',
        }}
      >
        <TrashSelectionBar rows={rows} actions={actions} />
      </ListTable>
    </ContentPage>
  );
};

export const PagesTrashPage = () => <TrashList kind="page" />;
export const CategoriesTrashPage = () => <TrashList kind="category" />;
export const TagsTrashPage = () => <TrashList kind="tag" />;
export const MenusTrashPage = () => <TrashList kind="menuItem" />;
