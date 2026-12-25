import { and, count, desc, eq, exists, not, notExists, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { postEvents } from '#/db/schema/post-events.ts';
import { posts } from '#/db/schema/posts.ts';
import type { SQL } from 'drizzle-orm';
import type { Paging } from '../inputs.ts';
import { columnsOf } from '../outputs.ts';
import { between, inCategory, type ReportScope } from './scope.ts';

/** Entries the website report's audit log lists. */
const LOGGED = 20;

/** What happened to a post, who did it (null: core's jobs) and when, as the table keeps it. */
export const AuditEntry = createSelectSchema(postEvents).omit({ orgId: true });

/** Posts moved to the Trash, restored from it and deleted forever in the range. */
export const TrashFigures = z.object({
  trashed: z.number(),
  restored: z.number(),
  /** Null for one category: a post deleted forever leaves no trace of its categories. */
  deleted: z.number().nullable(),
});

/** The post an event is about, if it is still there and matches. */
const eventPost = (scope: ReportScope, where: SQL | undefined) =>
  scope.tx
    .select({ id: posts.id })
    .from(posts)
    .where(and(eq(posts.id, postEvents.postId), where));

/**
 * The website's events in the range. A writer's report has the ones they did. A member who sees
 * every post sees all the rest but those of drafts held for another editor's review; a member
 * limited to some categories or post types, those of the posts they can see, which leaves out the posts
 * deleted forever.
 */
const visibleEvents = (scope: ReportScope, visible: SQL) =>
  scope.everyPost ? notExists(eventPost(scope, not(visible))) : exists(eventPost(scope, visible));

export const eventsIn = (scope: ReportScope) =>
  and(
    eq(postEvents.websiteId, scope.websiteId),
    between(postEvents.at, scope),
    scope.author ? eq(postEvents.userId, scope.author) : undefined,
    scope.author || !scope.visible ? undefined : visibleEvents(scope, scope.visible),
    scope.category ? exists(eventPost(scope, inCategory(scope.category))) : undefined,
  );

const counted = (kind: 'trashed' | 'restored' | 'deleted') =>
  sql<number>`count(*) filter (where ${postEvents.kind} = ${kind})`.mapWith(Number);

export const trashFigures = async (scope: ReportScope): Promise<z.infer<typeof TrashFigures>> => {
  const [row] = await scope.tx
    .select({
      trashed: counted('trashed'),
      restored: counted('restored'),
      deleted: counted('deleted'),
    })
    .from(postEvents)
    .where(eventsIn(scope));

  return {
    trashed: row?.trashed ?? 0,
    restored: row?.restored ?? 0,
    deleted: scope.category ? null : (row?.deleted ?? 0),
  };
};

/** The range's events a page at a time, newest first, and how many there are in all. */
export const auditPage = async (scope: ReportScope, { page, perPage }: z.infer<typeof Paging>) => {
  const [items, [total]] = await Promise.all([
    scope.tx
      .select(columnsOf(postEvents))
      .from(postEvents)
      .where(eventsIn(scope))
      .orderBy(desc(postEvents.at), desc(postEvents.id))
      .limit(perPage)
      .offset((page - 1) * perPage),
    scope.tx.select({ value: count() }).from(postEvents).where(eventsIn(scope)),
  ]);

  return { items, totalCount: total?.value ?? 0 };
};

/** The latest events in the range, newest first. */
export const auditLogReport = (scope: ReportScope) =>
  scope.tx
    .select(columnsOf(postEvents))
    .from(postEvents)
    .where(eventsIn(scope))
    .orderBy(desc(postEvents.at), desc(postEvents.id))
    .limit(LOGGED);
