import {
  IconCalendar,
  IconLetterCase,
  IconLink,
  IconPencil,
  IconPlus,
  IconTags,
  IconTrash,
  IconUser,
} from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, type RecordTableColumnDef, useOpenRecord } from 'erxes-ui';
import { ContentPage } from '~/components/ContentPage.tsx';
import { CodeCell, head, NameCell } from '~/components/list/cells.tsx';
import { ListBar, type ListField, useListQuery } from '~/components/list/ListBar.tsx';
import { RecordList } from '~/components/list/RecordList.tsx';
import { moreColumn, type RowAction } from '~/components/list/RowMenu.tsx';
import { useAccess } from '~/lib/access.tsx';
import { useT } from '~/i18n/i18n.ts';
import { TAG_TYPE } from '~/lib/records.ts';
import type { Outputs } from '~/lib/types.ts';
import { useCrud } from '~/lib/useCrud.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';

type Tag = Outputs['tags']['list']['tags'][number];

/** What the bar narrows tags by; the API applies each (`tags.list`). */
const FIELDS: ListField[] = [
  { path: 'subject.name', label: 'Name', type: 'text', icon: IconLetterCase },
  { path: 'subject.slug', label: 'Slug', type: 'text', icon: IconLink },
  { path: 'subject.createdBy', label: 'Created by', type: 'member', icon: IconUser },
  { path: 'subject.createdAt', label: 'Created', type: 'date', icon: IconCalendar },
];

const TagName = ({ tag }: { tag: Tag }) => {
  const { open } = useOpenRecord();

  return (
    <NameCell onClick={() => open({ contentType: TAG_TYPE, contentId: tag.id })}>
      <span
        className="size-3 shrink-0 rounded-full border bg-(--tag-color)"
        style={{ '--tag-color': tag.colorCode || 'transparent' }}
      />
      <span className="truncate">{tag.name}</span>
    </NameCell>
  );
};

const useTagColumns = (): RecordTableColumnDef<Tag>[] => {
  const { can } = useAccess();
  const { open } = useOpenRecord();
  const crud = useCrud(orpc.tags.key());
  const remove = useMutation(orpc.tags.remove.mutationOptions(crud));
  const actions = (tag: Tag): RowAction[] =>
    can('website.manage')
      ? [
          {
            label: 'Open',
            icon: IconPencil,
            onClick: () => open({ contentType: TAG_TYPE, contentId: tag.id }),
          },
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
      header: head(IconLetterCase, 'Name'),
      size: 280,
      cell: ({ row }) => <TagName tag={row.original} />,
    },
    {
      id: 'slug',
      header: head(IconLink, 'Slug'),
      size: 240,
      cell: ({ row }) => <CodeCell>{row.original.slug}</CodeCell>,
    },
  ];
};

/** `cms/:websiteId/tags`: the website's tags under core's list bar; each opens in core's side panel. */
export const TagsPage = () => {
  const t = useT();
  const { can } = useAccess();
  const { openNew } = useOpenRecord();
  const { websiteId, website } = useWebsite();
  const { filter, search, filtered } = useListQuery();
  const { data, isPending, error } = useQuery(
    orpc.tags.list.queryOptions({ input: { websiteId, perPage: 1000, search, filter } }),
  );
  const tags = data?.tags ?? [];
  const columns = useTagColumns();
  const add = () => openNew(TAG_TYPE, { websiteId });

  return (
    <ContentPage
      icon={IconTags}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Tags' },
      ]}
      filters={
        <ListBar
          id="tags"
          allLabel="All tags"
          fields={FIELDS}
          total={isPending ? undefined : data?.totalCount}
        />
      }
      actions={
        can('website.manage') && (
          <Button onClick={add}>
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
        filtered={filtered}
        empty={{
          icon: IconTags,
          title: 'No tags yet',
          description: 'Tags group posts across categories, such as a topic or a place.',
          action: can('website.manage') && { label: 'New tag', icon: IconPlus, onClick: add },
        }}
      />
    </ContentPage>
  );
};
