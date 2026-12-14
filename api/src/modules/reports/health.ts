import { and, count, desc, eq, gt, isNull, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { posts } from '#/db/schema/posts.ts';
import { translations } from '#/db/schema/translations.ts';
import type { Website } from '../access.ts';
import { onWebsite, type ReportScope } from './scope.ts';

const GAP_NAMES = ['thumbnail', 'category', 'excerpt', 'seoDescription', 'author'] as const;

type Gap = (typeof GAP_NAMES)[number];

/** What a published post lacks, by the name the report shows it under. */
const GAPS: Record<Gap, SQL> = {
  thumbnail: sql`${isNull(posts.thumbnail)}`,
  category: sql`cardinality(${posts.categoryIds}) = 0`,
  excerpt: sql`${eq(posts.excerpt, '')}`,
  // The website describes a post by its excerpt when it has no SEO description of its own.
  seoDescription: sql`${and(eq(posts.seoDescription, ''), eq(posts.excerpt, ''))}`,
  author: sql`(${posts.authorId} is null and ${posts.authorName} is null)`,
};

/** Posts the report lists, newest first; the counts cover them all. */
const LISTED = 100;

export const HealthReport = z.object({
  /** Published posts lacking each, and per other language those with no translation. */
  counts: z.object({
    thumbnail: z.number(),
    category: z.number(),
    excerpt: z.number(),
    seoDescription: z.number(),
    author: z.number(),
    translations: z.array(z.object({ language: z.string(), posts: z.number() })),
    /** Scheduled posts going live at the same minute as another. */
    sameSlot: z.number(),
  }),
  posts: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      publishedAt: z.date().nullable(),
      gaps: z.array(z.enum(GAP_NAMES)),
      /** The website's other languages it has no translation in. */
      untranslated: z.array(z.string()),
    }),
  ),
});

const counted = (gap: Gap) => sql<number>`count(*) filter (where ${GAPS[gap]})`.mapWith(Number);

const flagged = (gap: Gap) => sql<boolean>`${GAPS[gap]}`.mapWith(Boolean);

/** Scheduled posts going live at the same minute as another. */
const sameSlot = async (scope: ReportScope) => {
  const slots = scope.tx
    .select({ posts: count().as('posts') })
    .from(posts)
    .where(and(onWebsite(scope), eq(posts.status, 'scheduled')))
    .groupBy(sql`date_trunc('minute', ${posts.scheduledAt})`)
    .as('slots');

  const [row] = await scope.tx
    .select({ posts: sql<number>`coalesce(sum(${slots.posts}), 0)`.mapWith(Number) })
    .from(slots)
    .where(gt(slots.posts, 1));

  return row?.posts ?? 0;
};

/**
 * The published posts missing a thumbnail, category, excerpt, SEO description, author or a
 * translation: how many lack each, and the newest of them with what they lack.
 */
export const healthReport = async (
  scope: ReportScope,
  website: Website,
): Promise<z.infer<typeof HealthReport>> => {
  const others = website.languages.filter((language) => language !== website.language);
  const live = and(onWebsite(scope), eq(posts.status, 'published'));

  const missingLanguages = sql<
    string[]
  >`array(select l from unnest(${sql.param(others)}::text[]) as l
    where not exists (select 1 from ${translations} t where t.object_type = 'post'
      and t.object_id = ${posts.id} and t.language = l))`;

  const [[totals], perLanguage, rows, clashes] = await Promise.all([
    scope.tx
      .select({
        thumbnail: counted('thumbnail'),
        category: counted('category'),
        excerpt: counted('excerpt'),
        seoDescription: counted('seoDescription'),
        author: counted('author'),
      })
      .from(posts)
      .where(live),
    Promise.all(
      others.map(async (language) => {
        const [row] = await scope.tx
          .select({ value: count() })
          .from(posts)
          .where(
            and(
              live,
              sql`not exists (select 1 from ${translations} t where t.object_type = 'post'
                and t.object_id = ${posts.id} and t.language = ${language})`,
            ),
          );

        return { language, posts: row?.value ?? 0 };
      }),
    ),
    scope.tx
      .select({
        id: posts.id,
        title: posts.title,
        publishedAt: posts.publishedAt,
        untranslated: missingLanguages,
        thumbnail: flagged('thumbnail'),
        category: flagged('category'),
        excerpt: flagged('excerpt'),
        seoDescription: flagged('seoDescription'),
        author: flagged('author'),
      })
      .from(posts)
      .where(
        and(
          live,
          or(...GAP_NAMES.map((gap) => GAPS[gap]), sql`cardinality(${missingLanguages}) > 0`),
        ),
      )
      .orderBy(desc(posts.publishedAt), desc(posts.id))
      .limit(LISTED),
    sameSlot(scope),
  ]);

  return {
    counts: {
      thumbnail: totals?.thumbnail ?? 0,
      category: totals?.category ?? 0,
      excerpt: totals?.excerpt ?? 0,
      seoDescription: totals?.seoDescription ?? 0,
      author: totals?.author ?? 0,
      translations: perLanguage,
      sameSlot: clashes,
    },
    posts: rows.map(({ id, title, publishedAt, untranslated, ...gaps }) => ({
      id,
      title,
      publishedAt,
      untranslated,
      gaps: GAP_NAMES.filter((gap) => gaps[gap]),
    })),
  };
};
