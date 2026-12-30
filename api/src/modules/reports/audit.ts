import { and, desc, eq, exists, inArray, not, notExists, sql } from 'drizzle-orm';
import { z } from 'zod';
import { POST_EVENT_KINDS, type PostEventKind } from '#/db/enums.ts';
import { activity } from '#/db/schema/activity.ts';
import { posts } from '#/db/schema/posts.ts';
import type { SQL } from 'drizzle-orm';
import { between, inCategory, type ReportScope } from './scope.ts';

// The reports' view of the activity log: what happened to posts, without each field edited.

/** Entries the website report's audit log lists. */
const LOGGED = 20;

/** What happened to a post, who did it (null: core's jobs) and when. */
export const AuditEntry = z.object({
  id: z.string(),
  websiteId: z.string().nullable(),
  postId: z.string(),
  postTitle: z.string(),
  kind: z.enum(POST_EVENT_KINDS),
  userId: z.string().nullable(),
  at: z.date(),
  details: z.record(z.string(), z.string()),
});

/** An `AuditEntry`'s columns, of the entries `eventsIn` picks. */
export const auditColumns = {
  id: activity.id,
  websiteId: activity.websiteId,
  postId: activity.objectId,
  postTitle: activity.objectName,
  kind: sql<PostEventKind>`${activity.action}`,
  userId: activity.userId,
  at: activity.at,
  details: activity.details,
};

/** Posts moved to the Trash, restored from it and deleted forever in the range. */
export const TrashFigures = z.object({
  trashed: z.number(),
  restored: z.number(),
  /** Null for one category: a post deleted forever leaves no trace of its categories. */
  deleted: z.number().nullable(),
});

/** The post an entry is about, if it is still there and matches. */
const eventPost = (scope: ReportScope, where: SQL | undefined) =>
  scope.tx
    .select({ id: posts.id })
    .from(posts)
    .where(and(eq(posts.id, activity.objectId), where));

/**
 * The entries about posts the member may see. One who sees every post sees all but those of drafts
 * held for another editor's review; one limited to some categories or post types, those of the
 * posts they can see, which leaves out the posts deleted forever.
 */
export const visibleEvents = (scope: ReportScope) => {
  if (!scope.visible) return undefined;

  return scope.everyPost
    ? notExists(eventPost(scope, not(scope.visible)))
    : exists(eventPost(scope, scope.visible));
};

/** What happened to the website's posts in the range; a writer's report has what they did. */
export const eventsIn = (scope: ReportScope) =>
  and(
    eq(activity.websiteId, scope.websiteId),
    eq(activity.objectType, 'post'),
    inArray(activity.action, POST_EVENT_KINDS),
    between(activity.at, scope),
    scope.author ? eq(activity.userId, scope.author) : visibleEvents(scope),
    scope.category ? exists(eventPost(scope, inCategory(scope.category))) : undefined,
  );

const counted = (action: 'trashed' | 'restored' | 'deleted') =>
  sql<number>`count(*) filter (where ${activity.action} = ${action})`.mapWith(Number);

export const trashFigures = async (scope: ReportScope): Promise<z.infer<typeof TrashFigures>> => {
  const [row] = await scope.tx
    .select({
      trashed: counted('trashed'),
      restored: counted('restored'),
      deleted: counted('deleted'),
    })
    .from(activity)
    .where(eventsIn(scope));

  return {
    trashed: row?.trashed ?? 0,
    restored: row?.restored ?? 0,
    deleted: scope.category ? null : (row?.deleted ?? 0),
  };
};

/** The latest events in the range, newest first. */
export const auditLogReport = (scope: ReportScope) =>
  scope.tx
    .select(auditColumns)
    .from(activity)
    .where(eventsIn(scope))
    .orderBy(desc(activity.at), desc(activity.id))
    .limit(LOGGED);
