import { IconLanguage, IconPencil, IconPlus, IconTags, IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, type RecordTableColumnDef } from 'erxes-ui';
import { ContentPage } from '../../components/ContentPage.tsx';
import { useSheetParam } from '../../components/FormSheet.tsx';
import { ListFilter, useSearchParam } from '../../components/list/ListFilter.tsx';
import { RecordList } from '../../components/list/RecordList.tsx';
import { moreColumn, type RowAction } from '../../components/list/RowMenu.tsx';
import { TranslationsSheet } from '../../components/TranslationsSheet.tsx';
import { useAccess } from '../../lib/access.tsx';
import { useT } from '../../lib/i18n.ts';
import { useCrud } from '../../lib/useCrud.ts';
import { useWebsite, websitePath } from '../../lib/website.ts';
import { orpc } from '../../orpc.ts';
import { type Tag, TagSheet } from './TagSheet.tsx';

const NameCell = ({ tag }: { tag: Tag }) => {
  const { open } = useSheetParam('tag');

  return (
    <Button variant="ghost" className="w-full justify-start" onClick={() => open(tag.id)}>
      <span
        className="size-3 shrink-0 rounded-full border bg-(--tag-color)"
        style={{ '--tag-color': tag.colorCode || 'transparent' }}
      />
      <span className="truncate">{tag.name}</span>
    </Button>
  );
};

const useTagColumns = (translatable: boolean): RecordTableColumnDef<Tag>[] => {
  const t = useT();
  const { can } = useAccess();
  const edit = useSheetParam('tag');
  const translate = useSheetParam('translate');
  const crud = useCrud(orpc.tags.key());
  const remove = useMutation(orpc.tags.remove.mutationOptions(crud));
  const actions = (tag: Tag): RowAction[] =>
    can('website.manage')
      ? [
          { label: 'Edit', icon: IconPencil, onClick: () => edit.open(tag.id) },
          ...(translatable
            ? [{ label: 'Translations', icon: IconLanguage, onClick: () => translate.open(tag.id) }]
            : []),
          {
            label: 'Delete',
            icon: IconTrash,
            destructive: true,
            onClick: () =>
              void crud
                .confirmDelete(tag.name, 'Posts lose this tag.')
                .then(() => remove.mutate({ id: tag.id })),
          },
        ]
      : [];

  return [
    moreColumn<Tag>((tag) => ({ name: tag.name, actions: actions(tag) })),
    {
      id: 'name',
      header: t('Name'),
      size: 280,
      cell: ({ row }) => <NameCell tag={row.original} />,
    },
    {
      id: 'slug',
      header: t('Slug'),
      size: 240,
      cell: ({ row }) => (
        <span className="truncate px-2 font-mono text-xs">{row.original.slug}</span>
      ),
    },
  ];
};

/** `cms/:websiteId/tags`: the website's tags; each opens in the side panel. */
export const TagsPage = () => {
  const t = useT();
  const { can } = useAccess();
  const { websiteId, website } = useWebsite();
  const search = useSearchParam();
  const edit = useSheetParam('tag');
  const translate = useSheetParam('translate');
  const { data, isPending, error } = useQuery(
    orpc.tags.list.queryOptions({ input: { websiteId, perPage: 1000, search } }),
  );
  const tags = data?.tags ?? [];
  const columns = useTagColumns((website?.languages.length ?? 0) > 1);

  return (
    <ContentPage
      icon={IconTags}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Tags' },
      ]}
      filters={<ListFilter id="tags" fields={[]} />}
      actions={
        can('website.manage') && (
          <Button onClick={() => edit.open()}>
            <IconPlus />
            {t('New tag')}
          </Button>
        )
      }
    >
      <RecordList
        tableId="tags"
        columns={columns}
        rows={tags}
        loading={isPending}
        error={error}
        empty="No tags yet"
      />
      <TagSheet
        websiteId={websiteId}
        open={edit.isNew || tags.some((tag) => tag.id === edit.openId)}
        tag={tags.find((tag) => tag.id === edit.openId)}
        onClose={edit.close}
      />
      <TranslationsSheet
        objectType="tag"
        objectId={translate.openId ?? undefined}
        website={website}
        onClose={translate.close}
      />
    </ContentPage>
  );
};
