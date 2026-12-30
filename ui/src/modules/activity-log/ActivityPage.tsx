import { memberQueries } from '@erxes/core-contract/client';
import {
  IconArrowsExchange,
  IconBolt,
  IconCalendar,
  IconCategory,
  IconHistory,
  IconLetterCase,
  IconUser,
} from '@tabler/icons-react';
import { useInfiniteQuery } from '@tanstack/react-query';
import {
  MemberLink,
  memberName,
  type RecordTableColumnDef,
  RecordTableInlineCell,
  useFormat,
  useListFilterParams,
  useMembersById,
} from 'erxes-ui';
import { ContentPage } from '~/components/ContentPage.tsx';
import { DateCell, head, TextCell } from '~/components/list/cells.tsx';
import { ListBar, type ListField } from '~/components/list/ListBar.tsx';
import { ListTable, nextPage } from '~/components/list/ListTable.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { client, orpc } from '~/orpc.ts';
import { EventIcon } from '@/reports/EventIcon.tsx';
import { ExportButton } from '@/reports/ExportButton.tsx';
import {
  ACTION_LABELS,
  ACTION_STYLES,
  type ActivityList,
  type ActivityRow,
  type ActivityWords,
  changeText,
  membersIn,
  nameOf,
  OBJECT_LABELS,
} from './activityText.ts';
import { activityWorkbook } from './activityWorkbook.ts';
import { RecordCell } from './RecordCell.tsx';

const PER_PAGE = 50;

/** Entries each request of an export asks for, and the most an export holds. */
const EXPORT_PAGE = 200;
const EXPORT_LIMIT = 10_000;

const optionsOf = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

/** What the bar narrows the log by; the API applies each (`activity.list`). */
const FIELDS: ListField[] = [
  {
    path: 'subject.objectType',
    label: 'Type',
    type: 'select',
    icon: IconCategory,
    options: optionsOf(OBJECT_LABELS),
  },
  {
    path: 'subject.action',
    label: 'What happened',
    type: 'select',
    icon: IconBolt,
    options: optionsOf(ACTION_LABELS),
  },
  { path: 'subject.userId', label: 'Who', type: 'member', icon: IconUser },
  { path: 'subject.at', label: 'When', type: 'date', icon: IconCalendar },
];

/**
 * Pages of the log as one. Entries added while it is read push the rest onto the next page, so
 * each is kept once.
 */
const joined = (pages: ActivityList[]): ActivityList => ({
  items: [
    ...new Map(pages.flatMap(({ items }) => items).map((entry) => [entry.id, entry])).values(),
  ],
  names: Object.fromEntries(pages.flatMap(({ names }) => Object.entries(names))),
  totalCount: pages.at(-1)?.totalCount ?? 0,
});

const Who = ({ userId }: { userId: string | null }) => {
  const t = useT();

  return userId ? (
    <RecordTableInlineCell>
      <MemberLink memberId={userId} members={memberQueries} />
    </RecordTableInlineCell>
  ) : (
    <TextCell className="text-muted-foreground">{t('Automatic')}</TextCell>
  );
};

const columnsWith = (words: ActivityWords): RecordTableColumnDef<ActivityRow>[] => [
  {
    id: 'action',
    header: head(IconBolt, 'What happened'),
    size: 170,
    cell: ({ row }) => (
      <span className="flex min-w-0 items-center pl-2">
        <EventIcon event={ACTION_STYLES[row.original.action]} />
        <TextCell>{words.t(ACTION_LABELS[row.original.action])}</TextCell>
      </span>
    ),
  },
  {
    id: 'name',
    header: head(IconLetterCase, 'Name'),
    size: 230,
    cell: ({ row }) => <RecordCell entry={row.original} name={nameOf(row.original, words)} />,
  },
  {
    id: 'type',
    header: head(IconCategory, 'Type'),
    size: 130,
    cell: ({ row }) => <TextCell>{words.t(OBJECT_LABELS[row.original.objectType])}</TextCell>,
  },
  {
    id: 'change',
    header: head(IconArrowsExchange, 'Change'),
    size: 270,
    cell: ({ row }) => <TextCell>{changeText(row.original, words)}</TextCell>,
  },
  {
    id: 'who',
    header: head(IconUser, 'Who'),
    size: 140,
    cell: ({ row }) => <Who userId={row.original.userId} />,
  },
  {
    id: 'at',
    header: head(IconCalendar, 'When'),
    // Room for the time after a date in Mongolian.
    size: 220,
    cell: ({ row }) => <DateCell value={row.original.at} />,
  },
];

/**
 * `activity`: everything members and jobs did to the website's posts, pages, menus and the rest,
 * newest first: what, the value before and after, who and when.
 */
export const ActivityPage = () => {
  const t = useT();
  const { dateTime } = useFormat();
  const { websiteId, website } = useWebsite();
  const { filter, search } = useListFilterParams();

  const query = useInfiniteQuery({
    ...orpc.activity.list.infiniteOptions({
      input: (page: number) => ({ websiteId, page, perPage: PER_PAGE, search, filter }),
      initialPageParam: 1,
      getNextPageParam: nextPage(PER_PAGE),
    }),
    // Every other page adds to the log.
    refetchOnMount: 'always',
  });

  const { items, names, totalCount } = joined(query.data?.pages ?? []);
  const members = useMembersById(items.flatMap(membersIn), memberQueries);

  const words: ActivityWords = {
    t,
    names,
    memberName: (id) => {
      const member = members.get(id);

      return member && memberName(member);
    },
    dateTime,
  };

  /** Every entry the bar leaves, `EXPORT_PAGE` at a time, up to `EXPORT_LIMIT`. */
  const everyEntry = async () => {
    const pages: ActivityList[] = [];

    for (let page = 1; page <= EXPORT_LIMIT / EXPORT_PAGE; page += 1) {
      // Each page waits on the one before, to know when the log ends.
      const result = await client.activity.list({
        websiteId,
        page,
        perPage: EXPORT_PAGE,
        search,
        filter,
      });

      pages.push(result);

      if (page * EXPORT_PAGE >= result.totalCount) break;
    }

    return activityWorkbook({ ...joined(pages), dateTime });
  };

  return (
    <ContentPage
      icon={IconHistory}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Activity log' },
      ]}
      filters={
        <ListBar
          id="activity"
          allLabel="All activity"
          fields={FIELDS}
          total={query.isPending ? undefined : totalCount}
        />
      }
      actions={
        <ExportButton
          title={[website?.name ?? 'website', t('Activity log')].join(' - ')}
          covers={filter || search ? t('Filtered') : undefined}
          range={{}}
          workbook={everyEntry}
        />
      }
    >
      <ListTable
        tableId="activity"
        columns={columnsWith(words)}
        rows={items}
        loading={query.isPending}
        error={query.error}
        hasNextPage={query.hasNextPage}
        onFetchMore={() => void query.fetchNextPage()}
        empty={{
          icon: IconHistory,
          title: 'Nothing here yet',
          description: 'Each change to the website shows here: what changed, who did it and when.',
        }}
      />
    </ContentPage>
  );
};
