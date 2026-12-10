import type writeXlsxFile from 'write-excel-file/browser';
import type { Outputs } from '~/lib/types.ts';

/** A workbook's sheets, as the writer's several-sheet form takes them. */
type Sheets = Parameters<typeof writeXlsxFile>[0];

export type Reports = Outputs['reports']['get'];

type Writer = Reports['writers'][number];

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
  writerName: (writer: Writer) => string;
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

/** The page's reports as an Excel workbook: a sheet per report, headers frozen. */
export const reportSheets = (data: Reports, { t, writerName }: SheetText): Sheets => [
  {
    sheet: t('Writers'),
    stickyRowsCount: 1,
    columns: [
      { width: 28 },
      { width: 12 },
      { width: 12 },
      { width: 12 },
      { width: 48 },
      { width: 14 },
    ],
    data: [
      header([
        t('Writer'),
        t('Published'),
        t('Drafts'),
        t('Views'),
        t('Most read'),
        t('Its views'),
      ]),
      ...data.writers.map((writer) => [
        writerName(writer),
        writer.published,
        writer.drafts,
        writer.views,
        writer.topPost ? writer.topPost.title || t('Untitled') : null,
        writer.topPost?.views ?? null,
      ]),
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
];
