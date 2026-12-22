import { and, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AUTHOR_KINDS } from '#/db/enums.ts';
import { posts } from '#/db/schema/posts.ts';
import {
  averageWords,
  isCreatedIn,
  isTrashedIn,
  ofWebsite,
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
  /** Of those drafts, the ones sent for review: waiting for an editor, or accepted. */
  inReview: z.number(),
  /** Posts waiting to go live now. */
  scheduled: z.number(),
  /**
   * Posts moved to the Trash in the range and still there: one deleted forever leaves no row to
   * name its author, and one restored is back in use.
   */
  trashed: z.number(),
  /** Views in the range on all their posts. */
  views: z.number(),
  /** The average words of their posts that went live in the range. */
  averageWords: z.number(),
  /** Their most read post in the range. */
  topPost: TopPost.nullable(),
});

const byline = [posts.authorKind, posts.authorId, posts.authorName] as const;

const bylineOf = {
  authorKind: posts.authorKind,
  authorId: posts.authorId,
  authorName: posts.authorName,
};

const keyOf = (row: { authorKind: string; authorId: string | null; authorName: string | null }) =>
  `${row.authorKind}:${row.authorId ?? ''}:${row.authorName ?? ''}`;

/**
 * Whether an author wrote in the range, published, has drafts open or was read: the writers an
 * average is taken over. Posts only scheduled or in the Trash don't make a writer.
 */
export const isWriting = (row: {
  created: number;
  published: number;
  drafts: number;
  views: number;
}) => row.created > 0 || row.published > 0 || row.drafts > 0 || row.views > 0;

/**
 * Each author's posts written and going live, drafts open and in review, posts scheduled, posts
 * moved to the Trash, views and average words in the range, most read first.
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
      inReview:
        sql<number>`count(*) filter (where ${inArray(posts.stage, ['sent', 'accepted'])})`.mapWith(
          Number,
        ),
      scheduled: sql<number>`count(*) filter (where ${eq(posts.status, 'scheduled')})`.mapWith(
        Number,
      ),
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

  const [rows, best, binned] = await Promise.all([
    totals.where(onWebsite(scope)).groupBy(...byline),
    tops.where(and(onWebsite(scope), gt(views, 0))).orderBy(...byline, desc(views), desc(posts.id)),
    scope.tx
      .select({ ...bylineOf, trashed: sql<number>`count(*)`.mapWith(Number) })
      .from(posts)
      .where(and(ofWebsite(scope), isTrashedIn(scope)))
      .groupBy(...byline),
  ]);

  const topOf = new Map(
    best.map(({ id, title, views: read, ...row }) => [keyOf(row), { id, title, views: read }]),
  );

  const trashedOf = new Map(binned.map((row) => [keyOf(row), row.trashed]));

  // A writer whose only posts of the range are in the Trash still gets their row.
  const writers = [
    ...rows.map((row) => ({ ...row, trashed: trashedOf.get(keyOf(row)) ?? 0 })),
    ...binned
      .filter((row) => !rows.some((other) => keyOf(other) === keyOf(row)))
      .map((row) => ({
        ...row,
        created: 0,
        published: 0,
        drafts: 0,
        inReview: 0,
        scheduled: 0,
        views: 0,
        averageWords: 0,
      })),
  ];

  return writers
    .filter((row) => isWriting(row) || row.scheduled > 0 || row.trashed > 0)
    .map((row) => ({ ...row, topPost: topOf.get(keyOf(row)) ?? null }))
    .toSorted((a, b) => b.views - a.views || b.published - a.published);
};
