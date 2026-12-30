import {
  IconCalendar,
  IconCode,
  IconForms,
  IconLetterCase,
  IconListCheck,
  IconListNumbers,
  IconPencil,
  IconPlus,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import {
  Badge,
  Button,
  type RecordTableColumnDef,
  RecordTableInlineCell,
  useOpenRecord,
  useListFilterParams,
} from 'erxes-ui';
import { ContentPage } from '~/components/ContentPage.tsx';
import { CodeCell, head, NameCell } from '~/components/list/cells.tsx';
import { ListBar, type ListField } from '~/components/list/ListBar.tsx';
import { ListTable } from '~/components/list/ListTable.tsx';
import { type Menu, MORE_COLUMN } from '~/components/list/RowMenu.tsx';
import { useAccess } from '~/lib/access.tsx';
import type { FieldGroup } from '~/lib/fieldGroups.ts';
import { useT } from '~/i18n/i18n.ts';
import { FIELD_GROUP_TYPE } from '~/lib/records.ts';
import { useTerms } from '~/lib/terms.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { useFieldGroupActions } from './FieldGroupPanel.tsx';

/** What the bar narrows groups by; the API applies each (`fieldGroups.list`). */
const useFields = (websiteId: string): ListField[] => {
  const { types } = useTerms(websiteId);

  return [
    { path: 'subject.label', label: 'Name', type: 'text', icon: IconLetterCase },
    { path: 'subject.code', label: 'Code', type: 'text', icon: IconCode },
    {
      path: 'subject.postTypeIds',
      label: 'Shows on',
      type: 'select',
      icon: IconListCheck,
      options: [
        { value: 'post', label: 'Posts' },
        { value: 'page', label: 'Pages' },
        { value: 'category', label: 'Categories' },
        ...types.map((type) => ({ value: type.id, label: type.pluralLabel })),
      ],
    },
    { path: 'subject.createdAt', label: 'Created', type: 'date', icon: IconCalendar },
  ];
};

const recordOf = ({ id }: FieldGroup) => ({ contentType: FIELD_GROUP_TYPE, contentId: id });

const useGroupColumns = (): {
  columns: RecordTableColumnDef<FieldGroup>[];
  rowMenu: (row: FieldGroup) => Menu;
} => {
  const t = useT();
  const { open } = useOpenRecord();
  const actions = useFieldGroupActions();

  return {
    rowMenu: (group) => ({
      name: group.label,
      actions: [
        { label: 'Open', icon: IconPencil, onClick: () => open(recordOf(group)) },
        ...actions(group),
      ],
    }),
    columns: [
      MORE_COLUMN,
      {
        id: 'name',
        header: head(IconLetterCase, 'Name'),
        size: 280,
        cell: ({ row }) => (
          <NameCell record={recordOf(row.original)}>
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
    ],
  };
};

/** `cms/:websiteId/settings/custom-fields`: extra fields posts, pages and categories carry. */
export const FieldGroupsPage = () => {
  const t = useT();
  const { can } = useAccess();
  const { openNew } = useOpenRecord();
  const { websiteId, website } = useWebsite();
  const { filter, search } = useListFilterParams();

  const {
    data = [],
    isPending,
    error,
  } = useQuery(orpc.fieldGroups.list.queryOptions({ input: { websiteId, search, filter } }));

  const { columns, rowMenu } = useGroupColumns();
  const add = () => openNew(FIELD_GROUP_TYPE, { websiteId });

  return (
    <ContentPage
      icon={IconForms}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Settings', to: websitePath(websiteId, 'settings') },
        { label: 'Custom fields' },
      ]}
      filters={
        <ListBar
          id="field-groups"
          allLabel="All custom fields"
          fields={useFields(websiteId)}
          total={isPending ? undefined : data.length}
        />
      }
      actions={
        can('website.manage') && (
          <Button onClick={add}>
            <IconPlus />
            {t('New group')}
          </Button>
        )
      }
    >
      <ListTable
        tableId="field_groups"
        columns={columns}
        rowMenu={rowMenu}
        rows={data}
        loading={isPending}
        error={error}
        empty={{
          icon: IconForms,
          title: 'No custom fields yet',
          description: 'Add fields such as a venue or a price that posts fill in.',
          action: can('website.manage') && { label: 'New group', icon: IconPlus, onClick: add },
        }}
      />
    </ContentPage>
  );
};
