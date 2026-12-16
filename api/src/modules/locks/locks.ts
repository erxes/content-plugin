import type { PluginMember } from '@erxes/plugin-sdk';
import { and, eq, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { liveSignal } from '#/db/core-functions.ts';
import { LOCKABLE, type Lockable } from '#/db/enums.ts';
import { editLocks } from '#/db/schema/edit-locks.ts';
import { writes } from '#/orpc.ts';
import { openWebsite, requireAny } from '../access.ts';
import { Id } from '../inputs.ts';
import { openPage } from '../pages/pages.ts';
import { openPost } from '../posts/open.ts';
import { requireStatusChange } from '../posts/posts.ts';
import { alive, topicsOf } from './editors.ts';

/** The website of a post or page the member may edit, or the error that says why not. */
const openEditable = async (tx: Tx, member: PluginMember, objectType: Lockable, id: string) => {
  if (objectType === 'post') {
    const { post } = await openPost(tx, member, id);

    requireStatusChange(member, undefined);

    return post.websiteId;
  }

  const page = await openPage(tx, id);

  await openWebsite(tx, member, page.websiteId);
  requireAny(member, PERMISSIONS.manage);

  return page.websiteId;
};

const Target = z.object({ objectType: z.enum(LOCKABLE), objectId: Id });

const EditLock = createSelectSchema(editLocks).omit({ orgId: true }).extend({ held: z.boolean() });

/**
 * Starts or renews the member's edit of a post or page. Someone else's live lock stays theirs,
 * and the answer names them with `held` false, unless `takeOver` moves it to the member.
 */
const lock = writes(PERMISSIONS.view)
  .route({
    summary:
      "Starts or renews the member's edit of a post or page; `held` is false when another member is editing it, unless `takeOver`",
  })
  .input(Target.extend({ takeOver: z.boolean().default(false) }))
  .output(EditLock)
  .handler(async ({ input: { objectType, objectId, takeOver }, context: { tx, member } }) => {
    const websiteId = await openEditable(tx, member, objectType, objectId);
    const target = and(eq(editLocks.objectType, objectType), eq(editLocks.objectId, objectId));

    const [current] = await tx
      .select({ userId: editLocks.userId, heartbeatAt: editLocks.heartbeatAt, alive })
      .from(editLocks)
      .where(target)
      .for('update');

    const mine = current?.userId === member.userId;
    const base = { websiteId, objectType, objectId };

    if (current?.alive && !mine && !takeOver) {
      return { ...base, userId: current.userId, heartbeatAt: current.heartbeatAt, held: false };
    }

    const [row] = await tx
      .insert(editLocks)
      .values({ ...base, orgId: member.orgId, userId: member.userId })
      .onConflictDoUpdate({
        target: [editLocks.orgId, editLocks.objectType, editLocks.objectId],
        set: { userId: member.userId, heartbeatAt: sql`now()` },
      })
      .returning({ userId: editLocks.userId, heartbeatAt: editLocks.heartbeatAt });

    if (!row) throw new Error(`The lock on ${objectType} ${objectId} was not written`);

    if (!current?.alive || !mine) await liveSignal(tx, topicsOf(objectType, websiteId, objectId));

    return { ...base, ...row, held: true };
  });

/** Ends the member's edit of a post or page, so the next member opens it without asking. */
const unlock = writes(PERMISSIONS.view)
  .route({ summary: "Ends the member's edit of a post or page" })
  .input(Target)
  .output(z.object({ released: z.boolean() }))
  .handler(async ({ input: { objectType, objectId }, context: { tx, member } }) => {
    const released = await tx
      .delete(editLocks)
      .where(
        and(
          eq(editLocks.objectType, objectType),
          eq(editLocks.objectId, objectId),
          eq(editLocks.userId, member.userId),
        ),
      )
      .returning({ websiteId: editLocks.websiteId });

    const [gone] = released;

    if (gone) await liveSignal(tx, topicsOf(objectType, gone.websiteId, objectId));

    return { released: Boolean(gone) };
  });

export const lockProcedures = { lock, unlock };
