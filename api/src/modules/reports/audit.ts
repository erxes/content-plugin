import { and, desc, eq, exists, gte, lte, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { postEvents } from '#/db/schema/post-events.ts';
import { posts } from '#/db/schema/posts.ts';
import { columnsOf } from '../outputs.ts';
import type { ReportScope } from './scope.ts';

/** Entries the website report's audit log lists. */
const LOGGED = 20;

/** What happened to a post, who did it (null: core's jobs) and when, as the table keeps it. */
export const AuditEntry = createSelectSchema(postEvents).omit({ orgId: true });

/** Posts moved to the Trash, restored from it and deleted forever in the range. */
export const TrashFigures = z.object({
  trashed: z.number(),
  restored: z.number(),
  deleted: z.number(),
});

/**
 * The website's events in the range. A writer's report has the ones they did; otherwise a member
 * limited to some categories sees those of the posts they can see, which leaves out the posts
 * deleted forever.
 */
export const eventsIn = (scope: ReportScope) =>
  and(
    eq(postEvents.websiteId, scope.websiteId),
    scope.from ? gte(postEvents.at, scope.from) : undefined,
    lte(postEvents.at, scope.to),
    scope.author ? eq(postEvents.userId, scope.author) : undefined,
    !scope.author && scope.visible
      ? exists(
          scope.tx
            .select({ id: posts.id })
            .from(posts)
            .where(and(eq(posts.id, postEvents.postId), scope.visible)),
        )
      : undefined,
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

  return row ?? { trashed: 0, restored: 0, deleted: 0 };
};

/** The latest events in the range, newest first. */
export const auditLogReport = (scope: ReportScope) =>
  scope.tx
    .select(columnsOf(postEvents))
    .from(postEvents)
    .where(eventsIn(scope))
    .orderBy(desc(postEvents.at), desc(postEvents.id))
    .limit(LOGGED);
