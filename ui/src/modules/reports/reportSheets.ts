import type writeXlsxFile from 'write-excel-file/browser';
import { humanize } from '~/lib/format.ts';
import type { Outputs } from '~/lib/types.ts';

/** A workbook's sheets, as the writer's several-sheet form takes them. */
export type Sheets = Parameters<typeof writeXlsxFile>[0];

type Sheet = Sheets[number];

type Cell = string | number | Date | null;

export type Reports = Outputs['reports']['get'];

export type WriterReport = Outputs['reports']['writers']['get'];

/** Who a row names: a writer, or a post's author. */
export type Byline = Pick<Reports['writers'][number], 'authorKind' | 'authorId' | 'authorName'>;

export type AuditEntry = Reports['auditLog'][number];

export type Gap = Reports['health']['posts'][number]['gaps'][number];

/** Each gap as the report names it, as English source text. */
export const GAP_LABELS: Record<Gap, string> = {
  thumbnail: 'No thumbnail',
  category: 'No category',
  excerpt: 'No excerpt',
  seoDescription: 'No SEO description',
  author: 'No author',
};

export const GAPS = Object.keys(GAP_LABELS).filter((gap): gap is Gap => gap in GAP_LABELS);

/** The words a workbook is written in, as the pages word them. */
export interface SheetText {
  t: (text: string, values?: Record<string, string>) => string;
  /** A writer's name, as the page shows it. */
  writerName: (writer: Byline) => string;
  /** What happened to a post, as the audit log words it. */
  eventText: (kind: WriterReport['history'][number]['kind'], title: string) => string;
  /** A weekday, Monday 1 to Sunday 7, in the member's language. */
  weekday: (day: number) => string;
}

/** Excel's own limits on a sheet's name: 31 characters, none of `:\/?*[]`. */
const sheetName = (name: string) => name.replaceAll(/[:\\/?*[\]]/g, ' ').slice(0, 31);

/**
 * A moment as the member's clock reads it. Excel has no time zones and the file writer reads a
 * date in UTC, so without this a post scheduled for 09:00 in Ulaanbaatar reads 01:00.
 */
const wallClock = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000);

/** A sheet: a bold header row kept in view, its rows, and each column's width in characters. */
export const sheet = (
  name: string,
  columns: [label: string, width: number][],
  rows: Cell[][],
  dateFormat = 'yyyy-mm-dd',
): Sheet => ({
  sheet: sheetName(name),
  stickyRowsCount: 1,
  columns: columns.map(([, width]) => ({ width })),
  dateFormat,
  data: [
    columns.map(([value]) => ({ value, fontWeight: 'bold' as const })),
    ...rows.map((row) => row.map((cell) => (cell instanceof Date ? wallClock(cell) : cell))),
  ],
});

const untitled = (title: string, t: SheetText['t']) => title || t('Untitled');

/** A day the API names as `yyyy-mm-dd`: its midnight on the member's clock. */
const asDate = (date: string) => new Date(`${date}T00:00:00`);

/** What a post lacks, as one line. */
export const lacks = (post: Reports['health']['posts'][number], t: SheetText['t']): string[] => [
  ...post.gaps.map((gap) => t(GAP_LABELS[gap])),
  ...post.untranslated.map((language) =>
    t('No {{language}} translation', { language: language.toUpperCase() }),
  ),
];

/** The first column of a series: what each bar covers. */
const bucketLabel = (bucket: Reports['activity']['bucket'], t: SheetText['t']) =>
  ({ day: t('Day'), week: t('Week of'), month: t('Month') })[bucket];

/** The period's figures beside the period before's; a writer's also beside the writers' average. */
export const summarySheet = (
  summary: Reports['summary'],
  { t }: SheetText,
  extra: { label: string; current: Cell; previous?: Cell; average?: Cell }[] = [],
  average?: Partial<Record<'published' | 'views', number>>,
): Sheet => {
  const { previous } = summary;

  const rows: { label: string; current: Cell; previous?: Cell; average?: Cell }[] = [
    { label: t('Posts written'), current: summary.created, previous: previous?.created },
    {
      label: t('Posts published'),
      current: summary.published,
      previous: previous?.published,
      average: average?.published,
    },
    {
      label: t('Views'),
      current: summary.views,
      previous: previous?.views,
      average: average?.views,
    },
    {
      label: t('Median hours to publish'),
      current: summary.hoursToPublish,
      previous: previous?.hoursToPublish,
    },
    { label: t('Drafts open'), current: summary.drafts },
    { label: t('Drafts untouched for 30 days'), current: summary.staleDrafts },
    { label: t('Scheduled'), current: summary.scheduled },
    { label: t('Next scheduled'), current: summary.nextScheduledAt },
    { label: t('Moved to trash'), current: summary.trashed, previous: previous?.trashed },
    { label: t('Restored'), current: summary.restored, previous: previous?.restored },
    ...(summary.deleted === null
      ? []
      : [
          {
            label: t('Deleted forever'),
            current: summary.deleted,
            previous: previous?.deleted,
          },
        ]),
    ...extra,
  ];

  return sheet(
    t('Summary'),
    [
      [t('Figure'), 32],
      [t('This period'), 16],
      [t('Period before'), 16],
      ...(average ? [[t("Writers' average"), 18] satisfies [string, number]] : []),
    ],
    rows.map((row) => [
      row.label,
      row.current,
      row.previous ?? null,
      ...(average ? [row.average ?? null] : []),
    ]),
    'yyyy-mm-dd hh:mm',
  );
};

/** Posts written and going live in each bar; a writer's also what the writers average. */
export const activitySheet = (
  activity: Reports['activity'],
  { t }: SheetText,
  desk?: number[],
): Sheet =>
  sheet(
    t('Post activity'),
    [
      [bucketLabel(activity.bucket, t), 14],
      [t('Written'), 12],
      [t('Published'), 12],
      ...(desk ? [[t("Writers' average"), 18] satisfies [string, number]] : []),
    ],
    activity.bars.map((bar, index) => [
      asDate(bar.from),
      bar.created,
      bar.published,
      ...(desk ? [desk[index] ?? null] : []),
    ]),
    activity.bucket === 'month' ? 'yyyy-mm' : 'yyyy-mm-dd',
  );

export const viewsSheet = (series: Reports['viewsSeries'], { t }: SheetText): Sheet =>
  sheet(
    t('Views'),
    [
      [bucketLabel(series.bucket, t), 14],
      [t('Views'), 12],
    ],
    series.bars.map((bar) => [asDate(bar.from), bar.views]),
    series.bucket === 'month' ? 'yyyy-mm' : 'yyyy-mm-dd',
  );

export const statusesSheet = (statuses: Reports['statuses'], { t }: SheetText): Sheet =>
  sheet(
    t('Posts by status'),
    [
      [t('Status'), 20],
      [t('Posts'), 12],
    ],
    statuses.map((row) => [t(humanize(row.status)), row.posts]),
  );

/** When posts went live: a row a weekday, a column an hour, and each weekday's total. */
export const heatmapSheet = (cells: Reports['heatmap'], { t, weekday }: SheetText): Sheet => {
  const hours = Array.from({ length: 24 }, (_, hour) => hour);
  const posts = new Map(cells.map((cell) => [`${cell.weekday}:${cell.hour}`, cell.posts]));

  return sheet(
    t('When posts go live'),
    [
      [t('Weekday'), 14],
      ...hours.map((hour): [string, number] => [`${String(hour).padStart(2, '0')}:00`, 7]),
      [t('Total'), 10],
    ],
    [1, 2, 3, 4, 5, 6, 7].map((day) => {
      const row = hours.map((hour) => posts.get(`${day}:${hour}`) ?? 0);

      return [weekday(day), ...row, row.reduce((sum, value) => sum + value, 0)];
    }),
  );
};

/** The most read posts; a writer's own report leaves out the writer. */
export const topPostsSheet = (
  posts: Reports['topPosts'],
  { t, writerName }: SheetText,
  { showAuthor = true } = {},
): Sheet =>
  sheet(
    t('Most viewed posts'),
    [
      [t('Post'), 56],
      ...(showAuthor ? [[t('Writer'), 28] satisfies [string, number]] : []),
      [t('Published'), 14],
      [t('Views'), 12],
    ],
    posts.map((post) => [
      untitled(post.title, t),
      ...(showAuthor ? [writerName(post)] : []),
      post.publishedAt,
      post.views,
    ]),
  );

export const categoriesSheet = (categories: Reports['categories'], { t }: SheetText): Sheet =>
  sheet(
    t('Categories'),
    [
      [t('Category'), 32],
      [t('Published'), 12],
      [t('Views'), 12],
    ],
    categories.map((category) => [
      category.name ?? t('No category'),
      category.published,
      category.views,
    ]),
  );

/** Everything done to posts: when, who and what, an automatic job named as such. */
export const auditSheet = (log: AuditEntry[], { t, writerName, eventText }: SheetText): Sheet =>
  sheet(
    t('Audit log'),
    [
      [t('When'), 18],
      [t('Who'), 28],
      [t('What'), 72],
    ],
    log.map((entry) => [
      entry.at,
      entry.userId
        ? writerName({ authorKind: 'member', authorId: entry.userId, authorName: null })
        : t('Automatic'),
      eventText(entry.kind, untitled(entry.postTitle, t)),
    ]),
    'yyyy-mm-dd hh:mm',
  );
