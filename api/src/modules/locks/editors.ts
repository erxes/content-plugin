import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import type { Lockable } from '#/db/enums.ts';
import { editLocks } from '#/db/schema/edit-locks.ts';

/**
 * A lock its editor stopped renewing for this long is free. The editor renews it every 20 s
 * (`ui/src/components/locks/useEditLock.ts`).
 */
const LOCK_SECONDS = 60;

/** Whether the lock's editor still renews it. */
export const alive = sql<boolean>`${editLocks.heartbeatAt} > now() - make_interval(secs => ${LOCK_SECONDS})`;

/** Lists of a website's posts or pages refetch on the first, the object's editor on the second. */
export const topicsOf = (objectType: Lockable, websiteId: string, objectId: string) => [
  `${objectType}-locks.${websiteId}`,
  `${objectType}-lock.${objectId}`,
];

/** Who is editing each of the posts or pages now, by id. */
const editorsOf = async (tx: Tx, objectType: Lockable, objectIds: string[]) => {
  if (!objectIds.length) return new Map<string, string>();

  const rows = await tx
    .select({ objectId: editLocks.objectId, userId: editLocks.userId })
    .from(editLocks)
    .where(
      and(eq(editLocks.objectType, objectType), inArray(editLocks.objectId, objectIds), alive),
    );

  return new Map(rows.map((row) => [row.objectId, row.userId]));
};

/** Each row with `editingBy`: the member editing it now, if any. */
export const withEditors = async <T extends { id: string }>(
  tx: Tx,
  objectType: Lockable,
  rows: T[],
) => {
  const editors = await editorsOf(
    tx,
    objectType,
    rows.map((row) => row.id),
  );

  return rows.map((row) => ({ ...row, editingBy: editors.get(row.id) ?? null }));
};

/**
 * Refuses a change to posts or pages another member is editing now, as from a tab they took one
 * from.
 */
export const requireNotEditedByOther = async (
  tx: Tx,
  member: PluginMember,
  objectType: Lockable,
  objectIds: string[],
) => {
  const editors = await editorsOf(tx, objectType, objectIds);
  const editor = [...editors.values()].find((userId) => userId !== member.userId);

  if (editor) {
    throw new ORPCError('CONFLICT', {
      message: `Another member is editing this ${objectType} now`,
      data: { userId: editor },
    });
  }
};

/** Drops the locks of deleted posts or pages. */
export const removeLocks = (tx: Tx, objectType: Lockable, objectIds: string[]) =>
  tx
    .delete(editLocks)
    .where(and(eq(editLocks.objectType, objectType), inArray(editLocks.objectId, objectIds)));
