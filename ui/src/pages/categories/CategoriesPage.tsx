import { IconCategory, IconPlus } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Button, Spinner } from 'erxes-ui';
import { useState } from 'react';
import { ContentPage, PageSection } from '../../components/ContentPage.tsx';
import { SearchInput } from '../../components/SearchInput.tsx';
import { TranslationsDialog } from '../../components/TranslationsDialog.tsx';
import { useAccess } from '../../lib/access.tsx';
import { useT } from '../../lib/i18n.ts';
import { useWebsite, websitePath } from '../../lib/website.ts';
import { orpc } from '../../orpc.ts';
import { type Category, CategoryDialog } from './CategoryDialog.tsx';
import { CategoryTree } from './CategoryTree.tsx';

type Open = { kind: 'edit'; category?: Category } | { kind: 'translate'; category: Category };

/** `cms/:websiteId/categories`: the website's categories as a tree. */
export const CategoriesPage = () => {
  const t = useT();
  const { can } = useAccess();
  const { websiteId, website } = useWebsite();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<Open>();
  const close = () => setOpen(undefined);
  const { data, isPending } = useQuery(
    orpc.categories.list.queryOptions({
      input: { websiteId, perPage: 1000, ...(search ? { search } : {}) },
    }),
  );
  const categories = data?.categories ?? [];

  return (
    <ContentPage
      icon={IconCategory}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Categories' },
      ]}
      className="p-4"
      toolbar={<SearchInput value={search} onChange={setSearch} className="w-56" />}
      actions={
        can('website.manage') && (
          <Button onClick={() => setOpen({ kind: 'edit' })}>
            <IconPlus />
            {t('New category')}
          </Button>
        )
      }
    >
      <PageSection className="max-w-3xl">
        {isPending ? (
          <Spinner className="m-6" />
        ) : (
          <CategoryTree
            categories={categories}
            translatable={(website?.languages.length ?? 0) > 1}
            onEdit={(category) => setOpen({ kind: 'edit', category })}
            onTranslate={(category) => setOpen({ kind: 'translate', category })}
          />
        )}
      </PageSection>
      {open?.kind === 'edit' && (
        <CategoryDialog
          websiteId={websiteId}
          category={open.category}
          categories={categories}
          onClose={close}
        />
      )}
      {open?.kind === 'translate' && website && (
        <TranslationsDialog
          objectType="category"
          objectId={open.category.id}
          website={website}
          onClose={close}
        />
      )}
    </ContentPage>
  );
};
