import { sql } from 'drizzle-orm';
import { PLUGIN } from '#/config.ts';
import { entriesOf } from '#/modules/activity-log/from-events.ts';
import { recordActivity } from '#/modules/activity-log/record.ts';
import type { FieldChange } from '#/modules/activity.ts';
import type { Tx } from './client.ts';

// Core's functions for plugins in the shared database. They run in the
// plugin's own transaction, so an event exists only if the change commits.

export interface EventInput {
  type: string;
  payload: Record<string, unknown>;
  /** The customer it is about: it then shows on that customer's timeline too. */
  subjectType?: 'customer' | 'company' | null;
  subjectId?: string | null;
  summary?: string;
  link?: string;
  dedupeKey?: string;
  actorUserId?: string;
  /** The record it is about: a `TIMELINES` type and its id. */
  entityType?: string;
  entityId?: string;
  /** What an edit changed, for the activity log alone, when the payload doesn't say. */
  edit?: Edit;
}

/** The fields an edit changed, and the languages whose text it did. */
export interface Edit {
  changes: FieldChange<string>[];
  translated: string[];
}

/** Publishes the events in the order given, in one statement, and adds them to the activity log. */
export const publishEvents = async (tx: Tx, events: EventInput[]) => {
  if (!events.length) return;

  await tx.execute(sql`
    select core_publish_event(
      p_org_id => current_setting('app.org_id'),
      p_source => ${PLUGIN},
      p_type => e->>'type',
      p_payload => e->'payload',
      p_subject_type => e->>'subjectType',
      p_subject_id => e->>'subjectId',
      p_summary => e->>'summary',
      p_link => e->>'link',
      p_dedupe_key => e->>'dedupeKey',
      p_actor_user_id => e->>'actorUserId',
      p_entity_type => e->>'entityType',
      p_entity_id => e->>'entityId'
    )
    from jsonb_array_elements(${JSON.stringify(events)}::jsonb) with ordinality as events(e, n)
    order by n
  `);

  // One call publishes what one actor did.
  const [{ actorUserId } = {}] = events;

  await recordActivity(tx, actorUserId ? { userId: actorUserId } : null, events.flatMap(entriesOf));
};

/**
 * Tells the organisation's open browsers that `topics` changed, once the transaction commits.
 * The signal carries no data: the UI refetches (`useLiveSignal`).
 */
export const liveSignal = async (tx: Tx, topics: string[]) => {
  await tx.execute(sql`
    select core_live_signal(current_setting('app.org_id'), ${PLUGIN}, topic)
    from unnest(${sql.param(topics)}::text[]) as topic
  `);
};
