import type writeXlsxFile from 'write-excel-file/browser';
import type { Outputs } from '~/lib/types.ts';

/** A workbook's sheets, as the writer's several-sheet form takes them. */
type Sheets = Parameters<typeof writeXlsxFile>[0];

export type Reports = Outputs['reports']['get'];

/** Who a row names: a writer, or a post's author. */
export type Byline = Pick<Reports['writers'][number], 'authorKind' | 'authorId' | 'authorName'>;

/** The reports the workbook holds. */
export type SheetData = Pick<
  Reports,
  'writers' | 'topPosts' | 'categories' | 'health' | 'auditLog'
>;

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

interface SheetText {
  t: (text: string, values?: Record<string, string>) => string;
  /** A writer's name, as the page shows it. */
  writerName: (writer: Byline) => string;
  /** What an audit log entry says happened, as the page words it. */
  eventText: (entry: AuditEntry) => string;
}

const header = (labels: string[]) =>
  labels.map((value) => ({ value, fontWeight: 'bold' as const }));

/** What a post lacks, as one line. */
export const lacks = (post: Reports['health']['posts'][number], t: SheetText['t']): string[] => [
  ...post.gaps.map((gap) => t(GAP_LABELS[gap])),
  ...post.untranslated.map((language) =>
    t('No {{language}} translation', { language: language.toUpperCase() }),
  ),
];

/** The audit log as a sheet: when, who and what, an automatic job named as such. */
const auditSheet = (
  log: AuditEntry[],
  { t, writerName, eventText }: SheetText,
): Sheets[number] => ({
  sheet: t('Audit log'),
  stickyRowsCount: 1,
  columns: [{ width: 18 }, { width: 28 }, { width: 64 }],
  dateFormat: 'yyyy-mm-dd hh:mm',
  data: [
    header([t('When'), t('Who'), t('What')]),
    ...log.map((entry) => [
      entry.at,
      entry.userId
        ? writerName({ authorKind: 'member', authorId: entry.userId, authorName: null })
        : t('Automatic'),
      eventText(entry),
    ]),
  ],
});

/** The page's reports as an Excel workbook: a sheet per report, headers frozen. */
export const reportSheets = (data: SheetData, { t, writerName, eventText }: SheetText): Sheets => [
  {
    sheet: t('Writers'),
    stickyRowsCount: 1,
    columns: [
      { width: 28 },
      { width: 12 },
      { width: 12 },
      { width: 12 },
      { width: 12 },
      { width: 14 },
      { width: 48 },
      { width: 14 },
    ],
    data: [
      header([
        t('Writer'),
        t('Written'),
        t('Published'),
        t('Drafts'),
        t('Views'),
        t('Average words'),
        t('Most read'),
        t('Its views'),
      ]),
      ...data.writers.map((writer) => [
        writerName(writer),
        writer.created,
        writer.published,
        writer.drafts,
        writer.views,
        writer.averageWords,
        writer.topPost ? writer.topPost.title || t('Untitled') : null,
        writer.topPost?.views ?? null,
      ]),
    ],
  },
  {
    sheet: t('Most viewed posts'),
    stickyRowsCount: 1,
    columns: [{ width: 48 }, { width: 28 }, { width: 12 }],
    data: [
      header([t('Post'), t('Writer'), t('Views')]),
      ...data.topPosts.map((post) => [post.title || t('Untitled'), writerName(post), post.views]),
    ],
  },
  {
    sheet: t('Categories'),
    stickyRowsCount: 1,
    columns: [{ width: 32 }, { width: 12 }, { width: 12 }],
    data: [
      header([t('Category'), t('Published'), t('Views')]),
      ...data.categories.map((category) => [
        category.name ?? t('No category'),
        category.published,
        category.views,
      ]),
    ],
  },
  {
    sheet: t('Content health'),
    stickyRowsCount: 1,
    columns: [{ width: 48 }, { width: 14 }, { width: 60 }],
    dateFormat: 'yyyy-mm-dd',
    data: [
      header([t('Title'), t('Published'), t('Missing')]),
      ...data.health.posts.map((post) => [
        post.title || t('Untitled'),
        post.publishedAt,
        lacks(post, t).join(', '),
      ]),
    ],
  },
  auditSheet(data.auditLog, { t, writerName, eventText }),
];
