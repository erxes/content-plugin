import {
  IconAd2,
  IconCalendar,
  IconChartBar,
  IconClick,
  IconEye,
  IconLayoutBoard,
  IconLetterCase,
  IconPencil,
  IconPercentage,
  IconPlus,
  IconToggleRight,
  IconTrash,
  IconUser,
} from '@tabler/icons-react';
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { Button, type RecordTableColumnDef, useFormat, useListFilterParams } from 'erxes-ui';
import { Link, useNavigate } from 'react-router-dom';
import { ContentPage } from '~/components/ContentPage.tsx';
import { DateCell, head, NameCell } from '~/components/list/cells.tsx';
import { ListBar, type ListField } from '~/components/list/ListBar.tsx';
import { ListTable, nextPage } from '~/components/list/ListTable.tsx';
import { type Menu, MORE_COLUMN } from '~/components/list/RowMenu.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useT } from '~/i18n/i18n.ts';
import { humanize } from '~/lib/format.ts';
import type { Outputs } from '~/lib/types.ts';
import { useCrud } from '~/lib/useCrud.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { BANNER_STATUSES } from './bannerDraft.ts';
import { BannersOff } from './BannersOff.tsx';

type Row = Outputs['banners']['list']['banners'][number];

const PER_PAGE = 30;

/** Clicks per hundred views, to one decimal; nothing before the first view. */
export const clickRate = (clicks: number, impressions: number) =>
  impressions ? `${((clicks / impressions) * 100).toFixed(1)}%` : '';

const usePlacements = (websiteId: string) =>
  useQuery(orpc.bannerPlacements.list.queryOptions({ input: { websiteId } })).data ?? [];

/** What the bar narrows banners by; the API applies each (`banners.list`). */
const useFields = (websiteId: string): ListField[] => {
  const placements = usePlacements(websiteId);

  return [
    { path: 'subject.name', label: 'Name', type: 'text', icon: IconLetterCase },
    {
      path: 'subject.status',
      label: 'Status',
      type: 'select',
      icon: IconToggleRight,
      options: BANNER_STATUSES.map((value) => ({ value, label: humanize(value) })),
    },
    {
      path: 'subject.placementIds',
      label: 'Placement',
      type: 'select',
      icon: IconLayoutBoard,
      options: placements.map((placement) => ({ value: placement.id, label: placement.name })),
    },
    { path: 'subject.startsAt', label: 'Starts', type: 'date', icon: IconCalendar },
    { path: 'subject.endsAt', label: 'Ends', type: 'date', icon: IconCalendar },
    { path: 'subject.createdBy', label: 'Created by', type: 'member', icon: IconUser },
    { path: 'subject.createdAt', label: 'Created', type: 'date', icon: IconCalendar },
  ];
};

const Figure = ({ value }: { value: string }) => (
  <span className="w-full px-2 text-right tabular-nums">{value}</span>
);

const useColumns = (websiteId: string): RecordTableColumnDef<Row>[] => {
  const format = useFormat();
  const placements = usePlacements(websiteId);
  const nameOf = new Map(placements.map((placement) => [placement.id, placement.name]));

  return [
    MORE_COLUMN,
    {
      id: 'name',
      header: head(IconLetterCase, 'Name'),
      size: 260,
      cell: ({ row }) => (
        <NameCell to={websitePath(websiteId, `banners/detail/${row.original.id}`)}>
          <span className="truncate">{row.original.name}</span>
        </NameCell>
      ),
    },
    {
      id: 'status',
      header: head(IconToggleRight, 'Status'),
      size: 110,
      cell: ({ row }) => <StatusBadge className="mx-2" status={row.original.status} />,
    },
    {
      id: 'placements',
      header: head(IconLayoutBoard, 'Placements'),
      size: 200,
      cell: ({ row }) => (
        <span className="truncate px-2">
          {row.original.placementIds.flatMap((id) => nameOf.get(id) ?? []).join(', ')}
        </span>
      ),
    },
    {
      id: 'impressions',
      header: head(IconEye, 'Views'),
      size: 100,
      cell: ({ row }) => <Figure value={format.number(row.original.impressions)} />,
    },
    {
      id: 'clicks',
      header: head(IconClick, 'Clicks'),
      size: 100,
      cell: ({ row }) => <Figure value={format.number(row.original.clicks)} />,
    },
    {
      id: 'rate',
      header: head(IconPercentage, 'Click rate'),
      size: 110,
      cell: ({ row }) => (
        <Figure value={clickRate(row.original.clicks, row.original.impressions)} />
      ),
    },
    {
      id: 'startsAt',
      header: head(IconCalendar, 'Starts'),
      size: 170,
      cell: ({ row }) => <DateCell value={row.original.startsAt} />,
    },
    {
      id: 'endsAt',
      header: head(IconCalendar, 'Ends'),
      size: 170,
      cell: ({ row }) => <DateCell value={row.original.endsAt} />,
    },
  ];
};

/** Open and Delete, for each row's menu. */
const useRowMenu = (websiteId: string) => {
  const navigate = useNavigate();
  const crud = useCrud(orpc.banners.key());

  const remove = useMutation(
    orpc.banners.remove.mutationOptions({ onError: crud.onError, onSuccess: crud.onSuccess }),
  );

  return (banner: Row): Menu => ({
    name: banner.name,
    actions: [
      {
        label: 'Open',
        icon: IconPencil,
        onClick: () => void navigate(websitePath(websiteId, `banners/detail/${banner.id}`)),
      },
      {
        label: 'Delete',
        icon: IconTrash,
        destructive: true,
        onClick: () =>
          void crud
            .confirmDelete(banner.name, 'Its views and clicks go too.')
            .then(() => remove.mutate({ id: banner.id })),
      },
    ],
  });
};

/** `banners`: the website's banners newest first, with their views and clicks so far. */
export const BannersPage = () => {
  const t = useT();
  const navigate = useNavigate();
  const { websiteId, website } = useWebsite();
  const { filter, search } = useListFilterParams();
  const fields = useFields(websiteId);
  const columns = useColumns(websiteId);
  const rowMenu = useRowMenu(websiteId);
  const add = () => void navigate(websitePath(websiteId, 'banners/detail'));

  const query = useInfiniteQuery({
    ...orpc.banners.list.infiniteOptions({
      input: (page: number) => ({ websiteId, page, perPage: PER_PAGE, search, filter }),
      initialPageParam: 1,
      getNextPageParam: nextPage(PER_PAGE),
    }),
    enabled: website?.bannersEnabled === true,
  });

  const rows = query.data?.pages.flatMap((page) => page.banners) ?? [];

  return (
    <ContentPage
      icon={IconAd2}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Banners' },
      ]}
      filters={
        website?.bannersEnabled && (
          <ListBar
            id="banners"
            allLabel="All banners"
            fields={fields}
            total={query.data?.pages[0]?.totalCount}
          />
        )
      }
      actions={
        website?.bannersEnabled && (
          <>
            <Button
              variant="outline"
              render={<Link to={websitePath(websiteId, 'banners/report')} />}
            >
              <IconChartBar />
              {t('Report')}
            </Button>
            <Button onClick={add}>
              <IconPlus />
              {t('New banner')}
            </Button>
          </>
        )
      }
    >
      <BannersOff website={website}>
        <ListTable
          tableId="banners"
          columns={columns}
          rowMenu={rowMenu}
          rows={rows}
          loading={query.isPending}
          error={query.error}
          hasNextPage={query.hasNextPage}
          onFetchMore={() => void query.fetchNextPage()}
          empty={{
            icon: IconAd2,
            title: 'No banners yet',
            description: 'A banner is an ad or announcement the website shows in a placement.',
            action: { label: 'New banner', icon: IconPlus, onClick: add },
          }}
        />
      </BannersOff>
    </ContentPage>
  );
};
