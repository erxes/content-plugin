import {
  IconCalendar,
  IconCategory,
  IconCircleDashed,
  IconHierarchy,
  IconLetterCase,
  IconLink,
  IconPlus,
  IconTrash,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Button, useOpenRecord, useListFilterParams } from 'erxes-ui';
import { ContentPage } from '~/components/ContentPage.tsx';
import { ListBar, type ListField } from '~/components/list/ListBar.tsx';
import { ListTable, useSelectedRows } from '~/components/list/ListTable.tsx';
import { type BulkAction, SelectionBar } from '~/components/list/SelectionBar.tsx';
import { useAccess } from '~/lib/access.tsx';
import { humanize } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import { CATEGORY_TYPE } from '~/lib/records.ts';
import { useTerms } from '~/lib/terms.ts';
import { flattenTree, narrowedTree } from '~/lib/tree.ts';
import { useTreeFold } from '~/components/list/useTreeFold.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { useCategoryColumns } from './categoryColumns.tsx';
import { categoryOptions } from '~/lib/categoryTree.ts';

const STATUSES = ['active', 'inactive'];

/** What the bar narrows categories by; the API applies each (`categories.list`). */
const useFields = (websiteId: string): ListField[] => {
  const { categories } = useTerms(websiteId);

  return [
    { path: 'subject.name', label: 'Name', type: 'text', icon: IconLetterCase },
    { path: 'subject.slug', label: 'Slug', type: 'text', icon: IconLink },
    {
      path: 'subject.status',
      label: 'Status',
      type: 'select',
      icon: IconCircleDashed,
      options: STATUSES.map((value) => ({ value, label: humanize(value) })),
    },
    {
      path: 'subject.parentId',
      label: 'Parent',
      type: 'select',
      icon: IconHierarchy,
      options: categoryOptions(categories),
    },
    { path: 'subject.createdAt', label: 'Created', type: 'date', icon: IconCalendar },
  ];
};

/** With categories ticked: move them to the trash, after the same questions as one. */
const CategorySelectionBar = ({
  rows,
  ask,
}: {
  rows: { id: string; name: string }[];
  ask: (categories: { id: string; name: string }[]) => Promise<void>;
}) => {
  const { can } = useAccess();
  const selected = useSelectedRows(rows);

  const bulk: BulkAction[] = can('website.manage')
    ? [{ label: 'Move to trash', icon: IconTrash, run: () => ask(selected), destructive: true }]
    : [];

  return <SelectionBar ids={selected.map((row) => row.id)} actions={bulk} />;
};

/** `cms/:websiteId/categories`: the website's categories as a tree; each opens in core's side panel. */
export const CategoriesPage = () => {
  const t = useT();
  const { can } = useAccess();
  const { openNew } = useOpenRecord();
  const { websiteId, website } = useWebsite();
  const { filter, search } = useListFilterParams();

  const list = useQuery(
    orpc.categories.list.queryOptions({ input: { websiteId, perPage: 1000, search, filter } }),
  );

  // A filtered list shows each match's subcategories, and what a subcategory sits under.
  const narrowed = Boolean(search ?? filter);

  const everything = useQuery({
    ...orpc.categories.list.queryOptions({ input: { websiteId, perPage: 1000 } }),
    enabled: narrowed,
  });

  const matches = list.data?.categories ?? [];

  const tree = useTreeFold(
    'categories',
    flattenTree(narrowed ? narrowedTree(matches, everything.data?.categories ?? []) : matches),
  );

  const { columns, rowMenu, categoryActions } = useCategoryColumns(websiteId, tree.fold);
  const add = () => openNew(CATEGORY_TYPE, { websiteId });

  return (
    <ContentPage
      icon={IconCategory}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Categories' },
      ]}
      filters={
        <ListBar
          id="categories"
          allLabel="All categories"
          fields={useFields(websiteId)}
          total={list.isPending ? undefined : list.data?.totalCount}
        />
      }
      actions={
        can('website.manage') && (
          <Button onClick={add}>
            <IconPlus />
            {t('New category')}
          </Button>
        )
      }
    >
      <ListTable
        tableId="categories"
        columns={columns}
        rowMenu={rowMenu}
        rows={tree.rows}
        loading={list.isPending}
        error={list.error}
        stickyColumns={['checkbox', 'more', 'name']}
        empty={{
          icon: IconCategory,
          title: 'No categories yet',
          description: 'Categories sort posts into sections, nested as deep as needed.',
          action: can('website.manage') && { label: 'New category', icon: IconPlus, onClick: add },
        }}
      >
        <CategorySelectionBar rows={tree.rows} ask={categoryActions.ask} />
      </ListTable>
      {categoryActions.dialog}
    </ContentPage>
  );
};
