import { and, desc, eq, gt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AUTHOR_KINDS } from '#/db/enums.ts';
import { posts } from '#/db/schema/posts.ts';
import {
  averageWords,
  isCreatedIn,
  onWebsite,
  postViewsIn,
  publishedIn,
  type ReportScope,
} from './scope.ts';

const TopPost = z.object({ id: z.string(), title: z.string(), views: z.number() });

export const WriterRow = z.object({
  authorKind: z.enum(AUTHOR_KINDS),
  /** The member or customer; null for the website or an old site's author. */
  authorId: z.string().nullable(),
  /** An imported post's author on the old site. */
  authorName: z.string().nullable(),
  /** Posts written in the range. */
  created: z.number(),
  /** Posts that first went live in the range. */
  published: z.number(),
  /** Drafts not yet published, whenever written. */
  drafts: z.number(),
  /** Views in the range on all their posts. */
  views: z.number(),
  /** The average words of their posts that went live in the range. */
  averageWords: z.number(),
  /** Their most read post in the range. */
  topPost: TopPost.nullable(),
});

const byline = [posts.authorKind, posts.authorId, posts.authorName] as const;

const keyOf = (row: { authorKind: string; authorId: string | null; authorName: string | null }) =>
  `${row.authorKind}:${row.authorId ?? ''}:${row.authorName ?? ''}`;

/**
 * Each author's posts written and going live, drafts open, views and average words in the range,
 * most read first.
 */
export const writersReport = async (scope: ReportScope): Promise<z.infer<typeof WriterRow>[]> => {
  const { join, views } = postViewsIn(scope);

  const totals = scope.tx
    .select({
      authorKind: posts.authorKind,
      authorId: posts.authorId,
      authorName: posts.authorName,
      created: sql<number>`count(*) filter (where ${isCreatedIn(scope)})`.mapWith(Number),
      published: publishedIn(scope),
      drafts: sql<number>`count(*) filter (where ${eq(posts.status, 'draft')})`.mapWith(Number),
      views: sql<number>`coalesce(sum(${views}), 0)`.mapWith(Number),
      averageWords: averageWords(scope),
    })
    .from(posts)
    .$dynamic();

  const tops = scope.tx
    .selectDistinctOn([...byline], {
      authorKind: posts.authorKind,
      authorId: posts.authorId,
      authorName: posts.authorName,
      id: posts.id,
      title: posts.title,
      views: sql<number>`${views}`.mapWith(Number),
    })
    .from(posts)
    .$dynamic();

  if (join) {
    totals.leftJoin(join, eq(join.postId, posts.id));
    tops.leftJoin(join, eq(join.postId, posts.id));
  }

  const [rows, best] = await Promise.all([
    totals.where(onWebsite(scope)).groupBy(...byline),
    tops.where(and(onWebsite(scope), gt(views, 0))).orderBy(...byline, desc(views), desc(posts.id)),
  ]);

  const topOf = new Map(
    best.map(({ id, title, views: read, ...row }) => [keyOf(row), { id, title, views: read }]),
  );

  return rows
    .filter((row) => row.created > 0 || row.published > 0 || row.drafts > 0 || row.views > 0)
    .map((row) => ({ ...row, topPost: topOf.get(keyOf(row)) ?? null }))
    .toSorted((a, b) => b.views - a.views || b.published - a.published);
};
