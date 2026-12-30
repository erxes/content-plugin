import { sql } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import { activity } from '#/db/schema/activity.ts';
import { type Actor, changedFields, type FieldChange, type TrackedField } from '../activity.ts';

// The activity log: content's own table of what members and jobs did, written in the transaction
// that makes the change. `publishEvents` records what it publishes to core (`from-events.ts`);
// what core isn't told of is recorded here by its own module.

/** One line of the log. */
export type ActivityEntry = Omit<typeof activity.$inferInsert, 'id' | 'orgId' | 'userId' | 'at'>;

/** What a line is about. */
export type ActivityObject = Pick<
  ActivityEntry,
  'websiteId' | 'objectType' | 'objectId' | 'objectName'
>;

/** Records the entries as done by `actor`, or by no member with null. */
export const recordActivity = async (tx: Tx, actor: Actor, entries: ActivityEntry[]) => {
  if (!entries.length) return;

  await tx.insert(activity).values(
    entries.map((entry) => ({
      ...entry,
      orgId: sql`current_setting('app.org_id')`,
      userId: actor?.userId ?? null,
    })),
  );
};

/** One entry per changed field. */
export const changeEntries = (
  object: ActivityObject,
  changes: FieldChange<string>[],
): ActivityEntry[] =>
  changes.map(({ field, before, after }) => ({
    ...object,
    action: 'changed',
    field,
    before,
    after,
  }));

/** Records the tracked fields an edit changed: nothing for one that changed none. */
export const recordChanges = async <K extends string>(
  tx: Tx,
  actor: Actor,
  object: ActivityObject,
  edit: { before: Partial<Record<K, unknown>>; after: Partial<Record<K, unknown>> },
  fields: readonly TrackedField<K>[],
) => {
  await recordActivity(
    tx,
    actor,
    changeEntries(object, changedFields(edit.before, edit.after, fields)),
  );
};

/** A team member as the log names one: by user id, whose name core has. */
export const memberObject = (websiteId: string | null, userId: string): ActivityObject => ({
  websiteId,
  objectType: 'member',
  objectId: userId,
  objectName: '',
});
