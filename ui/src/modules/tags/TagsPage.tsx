import {
  IconCalendar,
  IconHierarchy,
  IconLetterCase,
  IconLink,
  IconPencil,
  IconPlus,
  IconTags,
  IconUser,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Button, type RecordTableColumnDef, useOpenRecord, useListFilterParams } from 'erxes-ui';
import { ContentPage } from '~/components/ContentPage.tsx';
import { CodeCell, head, NameCell } from '~/components/list/cells.tsx';
import { ListBar, type ListField } from '~/components/list/ListBar.tsx';
import { ListTable } from '~/components/list/ListTable.tsx';
import { type Menu, MORE_COLUMN, type RowAction } from '~/components/list/RowMenu.tsx';
import { useAccess } from '~/lib/access.tsx';
import { useT } from '~/i18n/i18n.ts';
import { TAG_TYPE } from '~/lib/records.ts';
import type { Outputs } from '~/lib/types.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { flattenTree, type TreePlace } from '~/lib/tree.ts';
import { type TreeFold, useTreeFold } from '~/components/list/useTreeFold.ts';
import { useTagActions, useWebsiteTags } from './TagPanel.tsx';

type Tag = Outputs['tags']['list']['tags'][number] & TreePlace;

/** What the bar narrows tags by; the API applies each (`tags.list`). */
const useFields = (websiteId: string): ListField[] => {
  const tags = useWebsiteTags(websiteId);

  return [
    { path: 'subject.name', label: 'Name', type: 'text', icon: IconLetterCase },
    { path: 'subject.slug', label: 'Slug', type: 'text', icon: IconLink },
    {
      path: 'subject.parentId',
      label: 'Parent',
      type: 'select',
      icon: IconHierarchy,
      options: tags.map((item) => ({ value: item.id, label: item.name })),
    },
    { path: 'subject.createdBy', label: 'Created by', type: 'member', icon: IconUser },
    { path: 'subject.createdAt', label: 'Created', type: 'date', icon: IconCalendar },
  ];
};

const TagName = ({ tag, fold }: { tag: Tag; fold: TreeFold }) => {
  const { open } = useOpenRecord();

  return (
    <NameCell
      tree={tag}
      fold={fold}
      onClick={() => open({ contentType: TAG_TYPE, contentId: tag.id })}
    >
      <span
        className="size-3 shrink-0 rounded-full border bg-(--tag-color)"
        style={{ '--tag-color': tag.colorCode || 'transparent' }}
      />
      <span className="truncate">{tag.name}</span>
    </NameCell>
  );
};

const useTagColumns = (
  fold: TreeFold,
): { columns: RecordTableColumnDef<Tag>[]; rowMenu: (row: Tag) => Menu } => {
  const { can } = useAccess();
  const { open } = useOpenRecord();
  const tagActions = useTagActions();

  const actions = (tag: Tag): RowAction[] =>
    can('website.manage')
      ? [
          {
            label: 'Open',
            icon: IconPencil,
            onClick: () => open({ contentType: TAG_TYPE, contentId: tag.id }),
          },
          ...tagActions(tag),
        ]
      : [];

  return {
    rowMenu: (tag) => ({ name: tag.name, actions: actions(tag) }),
    columns: [
      MORE_COLUMN,
      {
        id: 'name',
        header: head(IconLetterCase, 'Name'),
        size: 280,
        cell: ({ row }) => <TagName tag={row.original} fold={fold} />,
      },
      {
        id: 'slug',
        header: head(IconLink, 'Slug'),
        size: 240,
        cell: ({ row }) => <CodeCell>{row.original.slug}</CodeCell>,
      },
    ],
  };
};

/**
 * `cms/:websiteId/tags`: the website's tags as a tree under core's list bar; each opens in core's
 * side panel.
 */
export const TagsPage = () => {
  const t = useT();
  const { can } = useAccess();
  const { openNew } = useOpenRecord();
  const { websiteId, website } = useWebsite();
  const { filter, search } = useListFilterParams();

  const { data, isPending, error } = useQuery(
    orpc.tags.list.queryOptions({ input: { websiteId, perPage: 1000, search, filter } }),
  );

  // Each tag under its parent, as categories are; one whose parent is filtered out sits at the top.
  const tree = useTreeFold('tags', flattenTree(data?.tags ?? []));
  const { columns, rowMenu } = useTagColumns(tree.fold);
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
          fields={useFields(websiteId)}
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
      <ListTable
        tableId="tags"
        columns={columns}
        rowMenu={rowMenu}
        rows={tree.rows}
        loading={isPending}
        error={error}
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
