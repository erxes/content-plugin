import {
  IconCode,
  IconForms,
  IconLetterCase,
  IconListNumbers,
  IconPencil,
  IconPlus,
  IconTrash,
} from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Badge, Button, type RecordTableColumnDef, RecordTableInlineCell } from 'erxes-ui';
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
import type { FieldGroup } from '~/lib/fieldGroups.ts';
import { useT } from '~/i18n/i18n.ts';
import { useCrud } from '~/lib/useCrud.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { FieldGroupSheet } from './FieldGroupSheet.tsx';

const useGroupColumns = (): RecordTableColumnDef<FieldGroup>[] => {
  const t = useT();
  const edit = useSheetParam('group');
  const crud = useCrud(orpc.fieldGroups.key());
  const remove = useMutation(orpc.fieldGroups.remove.mutationOptions(crud));

  return [
    moreColumn<FieldGroup>((group) => ({
      name: group.label,
      actions: [
        { label: 'Edit', icon: IconPencil, onClick: () => edit.open(group.id) },
        {
          label: 'Delete',
          icon: IconTrash,
          destructive: true,
          onClick: () =>
            void crud
              .confirmDelete(group.label, 'Values saved in these fields go too.')
              .then(() => remove.mutate({ id: group.id })),
        },
      ],
    })),
    {
      id: 'name',
      header: head(IconLetterCase, 'Name'),
      size: 280,
      cell: ({ row }) => (
        <NameCell onClick={() => edit.open(row.original.id)}>
          <span className="truncate">{row.original.label}</span>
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
      id: 'fields',
      header: head(IconListNumbers, 'Fields'),
      size: 120,
      cell: ({ row }) => (
        <RecordTableInlineCell>
          <Badge variant="secondary">
            {t('Fields: {{total}}', { total: row.original.fields.length })}
          </Badge>
        </RecordTableInlineCell>
      ),
    },
  ];
};

/** `cms/:websiteId/custom-fields`: extra fields posts, pages and categories carry. */
export const FieldGroupsPage = () => {
  const t = useT();
  const { websiteId, website } = useWebsite();
  const search = useSearchParam();
  const edit = useSheetParam('group');
  const {
    data = [],
    isPending,
    error,
  } = useQuery(orpc.fieldGroups.list.queryOptions({ input: { websiteId } }));
  const groups = data.filter((group) => matchesSearch(search, group.label, group.code));
  const editing = data.find((group) => group.id === edit.openId);
  const columns = useGroupColumns();
  const filtered = useFiltered();

  return (
    <ContentPage
      icon={IconForms}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Custom fields' },
      ]}
      filters={<ListFilter id="field-groups" fields={[]} total={groups.length} />}
      actions={
        <Button onClick={() => edit.open()}>
          <IconPlus />
          {t('New group')}
        </Button>
      }
    >
      <RecordList
        tableId="field_groups"
        columns={columns}
        rows={groups}
        loading={isPending}
        error={error}
        filtered={filtered}
        empty={{
          icon: IconForms,
          title: 'No custom fields yet',
          description: 'Add fields such as a venue or a price that posts fill in.',
          action: { label: 'New group', icon: IconPlus, onClick: () => edit.open() },
        }}
      />
      <FieldGroupSheet
        websiteId={websiteId}
        open={edit.isNew || Boolean(editing)}
        group={editing}
        onClose={edit.close}
      />
    </ContentPage>
  );
};
