import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { POST_EVENT_KINDS } from '#/db/enums.ts';
import { postEvents } from '#/db/schema/post-events.ts';
import { postRevisions } from '#/db/schema/post-revisions.ts';
import { posts } from '#/db/schema/posts.ts';
import { eventsIn } from './audit.ts';
import { averageWords, isPublishedIn, onWebsite, type ReportScope } from './scope.ts';

/** Entries the writer's history and open drafts list. */
const LISTED = 15;

export const Quality = z.object({
  /** Posts that went live in the range, and how many of them lack each. */
  published: z.number(),
  noThumbnail: z.number(),
  noExcerpt: z.number(),
  noCategory: z.number(),
  averageWords: z.number(),
});

export const HistoryEntry = z.object({
  /** `saved`: a version of the post's text they saved; else what they did to the post. */
  kind: z.enum(['saved', ...POST_EVENT_KINDS]),
  postId: z.string(),
  title: z.string(),
  at: z.date(),
});

export const OpenDraft = z.object({
  id: z.string(),
  title: z.string(),
  updatedAt: z.date(),
  /** Whole days since it was last saved. */
  idleDays: z.number(),
});

const lacking = (gap: ReturnType<typeof sql>) =>
  sql<number>`count(*) filter (where ${gap})`.mapWith(Number);

/** How complete the posts that went live in the range are, and how long they run. */
export const qualityReport = async (scope: ReportScope): Promise<z.infer<typeof Quality>> => {
  const [row] = await scope.tx
    .select({
      published: sql<number>`count(*)`.mapWith(Number),
      noThumbnail: lacking(sql`${isNull(posts.thumbnail)}`),
      noExcerpt: lacking(sql`${eq(posts.excerpt, '')}`),
      noCategory: lacking(sql`cardinality(${posts.categoryIds}) = 0`),
      averageWords: averageWords(scope),
    })
    .from(posts)
    .where(and(onWebsite(scope), isPublishedIn(scope)));

  return row ?? { published: 0, noThumbnail: 0, noExcerpt: 0, noCategory: 0, averageWords: 0 };
};

/**
 * What the writer did in the range, newest first: the versions they saved, and what they did to
 * posts (published, moved to the Trash, sent for review…) by its title then.
 */
export const historyReport = async (
  scope: ReportScope & { author: string },
): Promise<z.infer<typeof HistoryEntry>[]> => {
  const [saved, done] = await Promise.all([
    scope.tx
      .select({ postId: posts.id, title: posts.title, at: postRevisions.createdAt })
      .from(postRevisions)
      .innerJoin(posts, eq(posts.id, postRevisions.postId))
      .where(
        and(
          onWebsite({ ...scope, author: null }),
          eq(postRevisions.userId, scope.author),
          scope.from ? sql`${postRevisions.createdAt} >= ${scope.from}` : undefined,
          sql`${postRevisions.createdAt} <= ${scope.to}`,
        ),
      )
      .orderBy(desc(postRevisions.createdAt))
      .limit(LISTED),
    scope.tx
      .select({
        postId: postEvents.postId,
        title: postEvents.postTitle,
        at: postEvents.at,
        kind: postEvents.kind,
      })
      .from(postEvents)
      .where(eventsIn(scope))
      .orderBy(desc(postEvents.at), desc(postEvents.id))
      .limit(LISTED),
  ]);

  return [...saved.map((entry) => ({ ...entry, kind: 'saved' as const })), ...done]
    .toSorted((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, LISTED);
};

/** The writer's drafts, the longest untouched first. */
export const openDraftsReport = async (scope: ReportScope) =>
  scope.tx
    .select({
      id: posts.id,
      title: posts.title,
      updatedAt: posts.updatedAt,
      idleDays: sql<number>`floor(extract(epoch from now() - ${posts.updatedAt}) / 86400)::int`,
    })
    .from(posts)
    .where(and(onWebsite(scope), eq(posts.status, 'draft')))
    .orderBy(asc(posts.updatedAt), asc(posts.id))
    .limit(LISTED);
