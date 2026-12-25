import { languageName } from '~/lib/format.ts';
import type { Outputs } from '~/lib/types.ts';
import type { CardReport } from './PeriodCard.tsx';
import {
  activitySheet,
  auditSheet,
  type AuditEntry,
  type Byline,
  categoriesSheet,
  GAP_LABELS,
  GAPS,
  heatmapSheet,
  lacks,
  type Reports,
  sheet,
  type SheetText,
  type Sheets,
  statusesSheet,
  summarySheet,
  topPostsSheet,
  viewsSheet,
  type WriterReport,
} from './reportSheets.ts';

/**
 * A report page's export: the members whose names it writes, looked up before it is written,
 * and its sheets in the member's words.
 */
export interface Workbook {
  members: string[];
  sheets: (text: SheetText) => Sheets;
}

export const membersOf = (bylines: Byline[]) =>
  bylines.flatMap((byline) =>
    byline.authorKind === 'member' && byline.authorId ? [byline.authorId] : [],
  );

/** One card's export: its sheet alone, and the members whose names it writes. */
export const cardBook = (
  build: (text: SheetText) => Sheets[number],
  members: string[] = [],
): Workbook => ({
  members,
  sheets: (text) => [build(text)],
});

type Waiting = Pick<Outputs['overview']['get'], 'upcoming' | 'attention'>;

/** What publishes or leaves the website in the coming week. */
export const upcomingSheet = (upcoming: Waiting['upcoming'], { t }: SheetText) =>
  sheet(
    t('Coming up this week'),
    [
      [t('Post'), 56],
      [t('What'), 16],
      [t('When'), 18],
    ],
    upcoming.map((item) => [
      item.title || t('Untitled'),
      t(item.event === 'publish' ? 'Publishes' : 'Archives'),
      item.at,
    ]),
    'yyyy-mm-dd hh:mm',
  );

/** What waits on someone: drafts, draft pages and posts a language lacks. */
export const attentionSheet = (attention: Waiting['attention'], { t }: SheetText) =>
  sheet(
    t('Needs attention'),
    [
      [t('What'), 40],
      [t('Count'), 12],
    ],
    [
      [t('Draft posts'), attention.drafts],
      [t('Draft pages'), attention.draftPages],
      ...attention.untranslated.map(({ language, posts }) => [
        t('Published posts not in {{language}}', { language: t(languageName(language)) }),
        posts,
      ]),
    ],
  );

const QUALITY = [
  ['published', 'Posts published'],
  ['noThumbnail', 'Published without a thumbnail'],
  ['noExcerpt', 'Published without an excerpt'],
  ['noCategory', 'Published in no category'],
  ['averageWords', 'Average words'],
] as const;

/** A writer's figures beside the writers' average. */
export const qualitySheet = (quality: WriterReport['quality'], { t }: SheetText) =>
  sheet(
    t('Quality'),
    [
      [t('Figure'), 36],
      [t('Theirs'), 12],
      [t("Writers' average"), 18],
    ],
    QUALITY.map(([key, label]) => [t(label), quality.theirs[key], quality.desk[key]]),
  );

/** What a writer did to their posts, newest first. */
export const historySheet = (history: WriterReport['history'], { t, eventText }: SheetText) =>
  sheet(
    t('Activity'),
    [
      [t('When'), 18],
      [t('What'), 72],
    ],
    history.map((entry) => [entry.at, eventText(entry.kind, entry.title || t('Untitled'))]),
    'yyyy-mm-dd hh:mm',
  );

/** A writer's drafts, the longest untouched first. */
export const openDraftsSheet = (drafts: WriterReport['openDrafts'], { t }: SheetText) =>
  sheet(
    t('Open drafts'),
    [
      [t('Title'), 56],
      [t('Last edited'), 18],
      [t('Days untouched'), 16],
    ],
    drafts.map((draft) => [draft.title || t('Untitled'), draft.updatedAt, draft.idleDays]),
    'yyyy-mm-dd hh:mm',
  );

/** `reports`: the figures, posts written and going live, views, statuses, and what waits. */
export const overviewWorkbook = (
  data: Reports,
  waiting: Pick<Outputs['overview']['get'], 'upcoming' | 'attention'>,
): Workbook => ({
  members: [],
  sheets: (text) => {
    return [
      summarySheet(data.summary, text),
      activitySheet(data.activity, text),
      viewsSheet(data.viewsSeries, text),
      statusesSheet(data.statuses, text),
      upcomingSheet(waiting.upcoming, text),
      attentionSheet(waiting.attention, text),
    ];
  },
});

/** `reports/posts`: the most read posts, when posts go live, and each category. */
export const postsWorkbook = (data: Reports): Workbook => ({
  members: membersOf(data.topPosts),
  sheets: (text) => [
    topPostsSheet(data.topPosts, text),
    heatmapSheet(data.heatmap, text),
    categoriesSheet(data.categories, text),
  ],
});

/** Each writer's figures, as the leaderboard ranks them. */
const writersSheet = (writers: Reports['writers'], { t, writerName }: SheetText) =>
  sheet(
    t('Writers'),
    [
      ['#', 6],
      [t('Writer'), 28],
      [t('Written'), 12],
      [t('Edited'), 12],
      [t('In review'), 12],
      [t('Scheduled'), 12],
      [t('Published'), 12],
      [t('Drafts'), 12],
      [t('Trashed'), 12],
      [t('Views'), 12],
      [t('Per post'), 12],
      [t('Average words'), 14],
      [t('Most read'), 56],
      [t('Its views'), 12],
    ],
    writers.map((writer, index) => [
      index + 1,
      writerName(writer),
      writer.created,
      writer.edited,
      writer.inReview,
      writer.scheduled,
      writer.published,
      writer.drafts,
      writer.trashed,
      writer.views,
      writer.published ? Math.round(writer.views / writer.published) : 0,
      writer.averageWords,
      writer.topPost ? writer.topPost.title || t('Untitled') : null,
      writer.topPost?.views ?? null,
    ]),
  );

/** `reports/writers`: the leaderboard. */
export const writersWorkbook = ({ writers }: Pick<Reports, 'writers'>): Workbook => ({
  members: membersOf(writers),
  sheets: (text) => [writersSheet(writers, text)],
});

/**
 * One category's report: its figures, charts and most read posts, and its writers unless the
 * report is one writer's.
 */
export const categoryWorkbook = (
  data: CardReport['data'],
  writers: Reports['writers'] = [],
): Workbook => ({
  members: membersOf([...writers, ...data.topPosts]),
  sheets: (text) => [
    summarySheet(data.summary, text),
    activitySheet(data.activity, text),
    viewsSheet(data.viewsSeries, text),
    statusesSheet(data.statuses, text),
    ...(writers.length ? [writersSheet(writers, text)] : []),
    topPostsSheet(data.topPosts, text),
    heatmapSheet(data.heatmap, text),
  ],
});

/** `reports/health`: how many posts lack each thing, and the posts missing something. */
export const healthWorkbook = (data: Reports): Workbook => ({
  members: [],
  sheets: ({ t }) => [
    sheet(
      t('Content health'),
      [
        [t('Check'), 48],
        [t('Posts'), 12],
      ],
      [
        [t('Drafts untouched for 30 days'), data.summary.staleDrafts],
        [t('Scheduled posts going live at the same time'), data.health.counts.sameSlot],
        ...GAPS.map((gap) => [t(GAP_LABELS[gap]), data.health.counts[gap]]),
        ...data.health.counts.translations.map(({ language, posts }) => [
          t('No {{language}} translation', { language: language.toUpperCase() }),
          posts,
        ]),
      ],
    ),
    sheet(
      t('Posts missing something'),
      [
        [t('Title'), 56],
        [t('Published'), 14],
        [t('Missing'), 60],
      ],
      data.health.posts.map((post) => [
        post.title || t('Untitled'),
        post.publishedAt,
        lacks(post, t).join(', '),
      ]),
    ),
  ],
});

/** `reports/audit`: every event of the period, and a line saying when there were more. */
export const auditWorkbook = (log: AuditEntry[], { more }: { more: number }): Workbook => ({
  members: log.flatMap((entry) => (entry.userId ? [entry.userId] : [])),
  sheets: (text) => {
    const audit = auditSheet(log, text);

    return [
      more
        ? {
            ...audit,
            data: [
              ...audit.data,
              [null, null, text.t('{{count}} older events left out', { count: String(more) })],
            ],
          }
        : audit,
    ];
  },
});

/** `reports/writers/:authorId`: everything the writer's report shows. */
export const writerWorkbook = (data: WriterReport): Workbook => ({
  members: [],
  sheets: (text) => {
    const { t } = text;

    return [
      summarySheet(
        data.summary,
        text,
        [
          { label: t('Rank by views'), current: data.rank },
          { label: t('Writers with posts'), current: data.writers },
          {
            label: t('Average words'),
            current: data.quality.theirs.averageWords,
            average: data.desk.averageWords,
          },
        ],
        { published: data.desk.published, views: data.desk.views },
      ),
      activitySheet(data.activity, text, data.deskPublished),
      viewsSheet(data.viewsSeries, text),
      statusesSheet(data.statuses, text),
      qualitySheet(data.quality, text),
      topPostsSheet(data.topPosts, text, { showAuthor: false }),
      heatmapSheet(data.heatmap, text),
      categoriesSheet(data.categories, text),
      historySheet(data.history, text),
      openDraftsSheet(data.openDrafts, text),
    ];
  },
});
