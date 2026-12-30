import { z } from 'zod';
import { EVENTS } from '#/events.ts';
import type { EventInput } from '#/db/core-functions.ts';
import {
  ACTIVITY_ACTIONS,
  ACTIVITY_OBJECTS,
  type ActivityAction,
  POST_STATUSES,
  type PostStatus,
} from '#/db/enums.ts';
import { type ActivityEntry, type ActivityObject, changeEntries } from './record.ts';

// The activity log's lines for the events content publishes to core, so that a change published
// is a change logged.

const Event = z.object({
  websiteId: z.string(),
  title: z.string().optional(),
  name: z.string().optional(),
  status: z.enum(POST_STATUSES).optional(),
  scheduledAt: z.string().nullish(),
  field: z.string().optional(),
  before: z.unknown().optional(),
  after: z.unknown().optional(),
  language: z.string().optional(),
  /** Subscribers a post was sent to. */
  created: z.number().optional(),
  added: z.number().optional(),
  removed: z.number().optional(),
  changed: z.number().optional(),
});

/** A category, tag or menu entry, which the website's own event names. */
const Structure = z.object({
  websiteId: z.string(),
  objectType: z.enum(ACTIVITY_OBJECTS),
  objectId: z.string(),
  objectName: z.string(),
  action: z.enum(ACTIVITY_ACTIONS),
  language: z.string().optional(),
});

const AddressChange = z.object({ before: z.string(), after: z.string() });

/** The action a post or page entering a status records; back to draft is `unpublished`. */
const STATUS_ACTIONS = {
  published: 'published',
  scheduled: 'scheduled',
  archived: 'archived',
  draft: 'unpublished',
} as const satisfies Record<PostStatus, ActivityAction>;

/** What each event about a post, page or website itself is in the log. */
const ACTIONS = new Map<string, ActivityAction>([
  [EVENTS.postCreated, 'created'],
  [EVENTS.postCopied, 'created'],
  [EVENTS.postChanged, 'changed'],
  [EVENTS.postPublished, 'published'],
  [EVENTS.postScheduled, 'scheduled'],
  [EVENTS.postUnpublished, 'unpublished'],
  [EVENTS.postArchived, 'archived'],
  [EVENTS.postTranslated, 'translated'],
  [EVENTS.postTrashed, 'trashed'],
  [EVENTS.postRestored, 'restored'],
  [EVENTS.postDeleted, 'deleted'],
  [EVENTS.postNotified, 'notified'],
  [EVENTS.pageCreated, 'created'],
  [EVENTS.pageChanged, 'changed'],
  [EVENTS.pagePublished, 'published'],
  [EVENTS.pageUnpublished, 'unpublished'],
  [EVENTS.pageBlocksChanged, 'changed'],
  [EVENTS.pageTranslated, 'translated'],
  // A page's deletion is its move to the Trash.
  [EVENTS.pageDeleted, 'trashed'],
  [EVENTS.websiteCreated, 'created'],
  [EVENTS.websiteChanged, 'changed'],
  [EVENTS.websiteLanguageAdded, 'language_added'],
  [EVENTS.websiteLanguageRemoved, 'language_removed'],
]);

const OBJECTS = new Map<string | undefined, 'post' | 'page' | 'website'>([
  ['content.post', 'post'],
  ['content.page', 'page'],
  ['content.website', 'website'],
]);

/** What goes to the Trash, though its event says deleted. */
const TRASHED = new Set<string>(['category', 'tag', 'menu']);

const structureEntries = (event: EventInput): ActivityEntry[] => {
  const { language, action, ...object } = Structure.parse(event.payload);

  if (event.edit) {
    return [
      ...changeEntries(object, event.edit.changes),
      ...event.edit.translated.map((code) => ({
        ...object,
        action: 'translated' as const,
        details: { language: code },
      })),
    ];
  }

  return [
    {
      ...object,
      action: action === 'deleted' && TRASHED.has(object.objectType) ? 'trashed' : action,
      details: language ? { language } : {},
    },
  ];
};

/** The status left, and when a scheduled post goes live. */
const statusDetails = (from: string, at: string | null | undefined): Record<string, string> =>
  at ? { from, at } : { from };

/** A new post or page: written, and its status unless it starts as a draft. */
const createdEntries = (
  object: ActivityObject,
  { status = 'draft', scheduledAt }: z.infer<typeof Event>,
): ActivityEntry[] => {
  if (status === 'draft') return [{ ...object, action: 'created' }];

  return [
    { ...object, action: 'created' },
    {
      ...object,
      action: STATUS_ACTIONS[status],
      details: statusDetails('draft', status === 'scheduled' ? scheduledAt : null),
    },
  ];
};

const detailsOf = (
  action: ActivityAction,
  { before, scheduledAt, language, created }: z.infer<typeof Event>,
): Record<string, string> => {
  if (language) return { language };

  if (created !== undefined) return { created: String(created) };

  if (typeof before !== 'string') return {};

  return statusDetails(before, action === 'scheduled' ? scheduledAt : null);
};

/** The lines an event adds to the log: none for one that names nothing the log keeps. */
export const entriesOf = (event: EventInput): ActivityEntry[] => {
  if (event.type === EVENTS.websiteStructureChanged) return structureEntries(event);

  const action = ACTIONS.get(event.type);
  const objectType = OBJECTS.get(event.entityType);

  if (!action || !objectType || !event.entityId) return [];

  const payload = Event.parse(event.payload);
  const { websiteId, title, name, field, before, after } = payload;

  const object = {
    websiteId,
    objectType,
    objectId: event.entityId,
    objectName: title ?? name ?? '',
  };

  if (event.type === EVENTS.pageBlocksChanged) {
    const { added = 0, removed = 0, changed = 0 } = payload;

    const details = {
      added: String(added),
      removed: String(removed),
      changed: String(changed),
    };

    return [{ ...object, action, field: 'blocks', details }];
  }

  if (action === 'created') return createdEntries(object, payload);

  // A post's address has an action of its own, which its writer's history lists.
  if (objectType === 'post' && field === 'slug') {
    const { before: from, after: to } = AddressChange.parse(payload);

    return [{ ...object, action: 'slug_changed', details: { from, to } }];
  }

  if (field) return [{ ...object, action, field, before, after }];

  return [{ ...object, action, details: detailsOf(action, payload) }];
};
