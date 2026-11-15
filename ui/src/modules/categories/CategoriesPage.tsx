import { IconCategory, IconCircleDashed, IconPlus } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Button } from 'erxes-ui';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { ContentPage } from '~/components/ContentPage.tsx';
import { useSheetParam } from '~/components/FormSheet.tsx';
import { ListFilter, useFiltered, useSearchParam } from '~/components/list/ListFilter.tsx';
import { RecordList } from '~/components/list/RecordList.tsx';
import { TranslationsSheet } from '~/components/TranslationsSheet.tsx';
import { useAccess } from '~/lib/access.tsx';
import { humanize } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import { useTerms } from '~/lib/terms.ts';
import { flattenTree } from '~/lib/tree.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { useCategoryColumns } from './categoryColumns.tsx';
import { CategorySheet } from './CategorySheet.tsx';

const STATUSES = ['active', 'inactive'] as const;

const STATUS_FIELD = {
  key: 'status',
  label: 'Status',
  icon: IconCircleDashed,
  options: STATUSES.map((value) => ({ value, label: humanize(value) })),
};

/** The categories under the filter bar, in tree order. */
const useCategories = (websiteId: string) => {
  const search = useSearchParam();
  const [status] = useQueryState('status', parseAsStringLiteral(STATUSES));
  const query = useQuery(
    orpc.categories.list.queryOptions({
      input: { websiteId, perPage: 1000, search, status: status ?? undefined },
    }),
  );

  return { ...query, rows: flattenTree(query.data?.categories ?? []) };
};

/** `cms/:websiteId/categories`: the website's categories as a tree; each opens in the side panel. */
export const CategoriesPage = () => {
  const t = useT();
  const { can } = useAccess();
  const { websiteId, website } = useWebsite();
  const edit = useSheetParam('category');
  const translate = useSheetParam('translate');
  const list = useCategories(websiteId);
  const { categories } = useTerms(websiteId);
  const editing = categories.find((category) => category.id === edit.openId);
  const columns = useCategoryColumns((website?.languages.length ?? 0) > 1);
  const filtered = useFiltered(['status']);

  return (
    <ContentPage
      icon={IconCategory}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Categories' },
      ]}
      filters={<ListFilter id="categories" fields={[STATUS_FIELD]} total={list.rows.length} />}
      actions={
        can('website.manage') && (
          <Button onClick={() => edit.open()}>
            <IconPlus />
            {t('New category')}
          </Button>
        )
      }
    >
      <RecordList
        tableId="categories"
        columns={columns}
        rows={list.rows}
        loading={list.isPending}
        error={list.error}
        stickyColumns={['more', 'name']}
        filtered={filtered}
        empty={{
          icon: IconCategory,
          title: 'No categories yet',
          description: 'Categories sort posts into sections, nested as deep as needed.',
          action: can('website.manage') && {
            label: 'New category',
            icon: IconPlus,
            onClick: () => edit.open(),
          },
        }}
      />
      <CategorySheet
        websiteId={websiteId}
        open={edit.isNew || Boolean(editing)}
        category={editing}
        categories={categories}
        onClose={edit.close}
      />
      <TranslationsSheet
        objectType="category"
        objectId={translate.openId ?? undefined}
        website={website}
        onClose={translate.close}
      />
    </ContentPage>
  );
};
