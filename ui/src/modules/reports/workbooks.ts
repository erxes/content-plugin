import { languageName } from '~/lib/format.ts';
import type { Outputs } from '~/lib/types.ts';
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

const membersOf = (bylines: Byline[]) =>
  bylines.flatMap((byline) =>
    byline.authorKind === 'member' && byline.authorId ? [byline.authorId] : [],
  );

/** `reports`: the figures, posts written and going live, views, statuses, and what waits. */
export const overviewWorkbook = (
  data: Reports,
  waiting: Pick<Outputs['overview']['get'], 'upcoming' | 'attention'>,
): Workbook => ({
  members: [],
  sheets: (text) => {
    const { t } = text;

    return [
      summarySheet(data.summary, text),
      activitySheet(data.activity, text),
      viewsSheet(data.viewsSeries, text),
      statusesSheet(data.statuses, text),
      sheet(
        t('Coming up this week'),
        [
          [t('Post'), 56],
          [t('What'), 16],
          [t('When'), 18],
        ],
        waiting.upcoming.map((item) => [
          item.title || t('Untitled'),
          t(item.event === 'publish' ? 'Publishes' : 'Archives'),
          item.at,
        ]),
        'yyyy-mm-dd hh:mm',
      ),
      sheet(
        t('Needs attention'),
        [
          [t('What'), 40],
          [t('Count'), 12],
        ],
        [
          [t('Draft posts'), waiting.attention.drafts],
          [t('Draft pages'), waiting.attention.draftPages],
          ...waiting.attention.untranslated.map(({ language, posts }) => [
            t('Published posts not in {{language}}', { language: t(languageName(language)) }),
            posts,
          ]),
        ],
      ),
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

/** `reports/writers`: the leaderboard, as the page ranks it. */
export const writersWorkbook = (data: Reports): Workbook => ({
  members: membersOf(data.writers),
  sheets: ({ t, writerName }) => [
    sheet(
      t('Writers'),
      [
        ['#', 6],
        [t('Writer'), 28],
        [t('Written'), 12],
        [t('Published'), 12],
        [t('Drafts'), 12],
        [t('Views'), 12],
        [t('Per post'), 12],
        [t('Average words'), 14],
        [t('Most read'), 56],
        [t('Its views'), 12],
      ],
      data.writers.map((writer, index) => [
        index + 1,
        writerName(writer),
        writer.created,
        writer.published,
        writer.drafts,
        writer.views,
        writer.published ? Math.round(writer.views / writer.published) : 0,
        writer.averageWords,
        writer.topPost ? writer.topPost.title || t('Untitled') : null,
        writer.topPost?.views ?? null,
      ]),
    ),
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

const QUALITY = [
  ['published', 'Posts published'],
  ['noThumbnail', 'Published without a thumbnail'],
  ['noExcerpt', 'Published without an excerpt'],
  ['noCategory', 'Published in no category'],
  ['averageWords', 'Average words'],
] as const;

/** `reports/writers/:authorId`: everything the writer's report shows. */
export const writerWorkbook = (data: WriterReport): Workbook => ({
  members: [],
  sheets: (text) => {
    const { t, eventText } = text;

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
      sheet(
        t('Quality'),
        [
          [t('Figure'), 36],
          [t('Theirs'), 12],
          [t("Writers' average"), 18],
        ],
        QUALITY.map(([key, label]) => [t(label), data.quality.theirs[key], data.quality.desk[key]]),
      ),
      topPostsSheet(data.topPosts, text, { showAuthor: false }),
      heatmapSheet(data.heatmap, text),
      categoriesSheet(data.categories, text),
      sheet(
        t('Activity'),
        [
          [t('When'), 18],
          [t('What'), 72],
        ],
        data.history.map((entry) => [
          entry.at,
          eventText(entry.kind, entry.title || t('Untitled')),
        ]),
        'yyyy-mm-dd hh:mm',
      ),
      sheet(
        t('Open drafts'),
        [
          [t('Title'), 56],
          [t('Last edited'), 18],
          [t('Days untouched'), 16],
        ],
        data.openDrafts.map((draft) => [
          draft.title || t('Untitled'),
          draft.updatedAt,
          draft.idleDays,
        ]),
        'yyyy-mm-dd hh:mm',
      ),
    ];
  },
});
