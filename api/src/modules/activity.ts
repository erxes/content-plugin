import type { Tx } from '#/db/client.ts';
import type { Translatable } from '#/db/enums.ts';
import type { EventInput } from '#/db/core-functions.ts';
import { translationsOf } from './translations/fields.ts';

// What happens to posts, pages and websites goes on their own timelines in core as events
// published in the change's transaction (posts/activity.ts, pages/activity.ts,
// websites/activity.ts). This file holds what they share.

/** Who did it: a member, or nobody for a website's server, a customer or the schedule. */
export type Actor = { userId: string } | null;

/** An event without the record it is about; `about` adds that. */
export type RecordEvent = Omit<EventInput, 'payload' | 'entityType' | 'entityId'> & {
  payload?: Record<string, unknown>;
};

/** `event` on the timeline of `entityType` `entityId`, by `actor`, with `base` first in the payload. */
export const about = (
  actor: Actor,
  entity: { type: string; id: string; link: string },
  base: Record<string, unknown>,
  { payload, ...event }: RecordEvent,
): EventInput => ({
  ...(actor ? { actorUserId: actor.userId } : {}),
  entityType: entity.type,
  entityId: entity.id,
  link: entity.link,
  ...event,
  payload: { ...base, ...payload },
});

/** A field an edit is published for; `values: false` leaves long or binary values out of the payload. */
export interface TrackedField<K extends string> {
  key: K;
  label: string;
  values?: boolean;
}

/** Fields tracked for the activity log alone, which names each by its key; `long` ones lose their values. */
export const trackFields = <K extends string>(kept: K[], long: K[] = []): TrackedField<K>[] => [
  ...kept.map((key) => ({ key, label: key })),
  ...long.map((key) => ({ key, label: key, values: false })),
];

const comparable = (value: unknown) => JSON.stringify(value ?? null);

const plain = (value: unknown) => (value instanceof Date ? value.toISOString() : (value ?? null));

export interface FieldChange<K extends string> {
  field: K;
  label: string;
  before?: unknown;
  after?: unknown;
}

/** The tracked fields that differ between `before` and `after`, with their values when kept. */
export const changedFields = <K extends string>(
  before: Partial<Record<K, unknown>>,
  after: Partial<Record<K, unknown>>,
  fields: readonly TrackedField<K>[],
): FieldChange<K>[] =>
  fields
    .filter(({ key }) => comparable(before[key]) !== comparable(after[key]))
    .map(({ key, label, values = true }) =>
      values
        ? { field: key, label, before: plain(before[key]), after: plain(after[key]) }
        : { field: key, label },
    );

/** `'a'` → `"a"`; an empty name reads as Untitled. */
export const named = (name: string) => `"${name.trim() || 'Untitled'}"`;

/**
 * The object's translations as they are now; `changed` after a write gives the languages whose
 * text it changed, so saving the same text again publishes nothing.
 */
export const watchTranslations = async (tx: Tx, objectType: Translatable, objectId: string) => {
  const textOf = async () =>
    new Map(
      (await translationsOf(tx, objectType, objectId)).map((row) => [
        row.language,
        comparable([
          row.title,
          row.content,
          row.excerpt,
          row.slug,
          row.seoTitle,
          row.seoDescription,
          row.customFieldsData,
        ]),
      ]),
    );

  const before = await textOf();

  return {
    changed: async () =>
      [...(await textOf())]
        .filter(([language, text]) => before.get(language) !== text)
        .map(([language]) => language),
  };
};
