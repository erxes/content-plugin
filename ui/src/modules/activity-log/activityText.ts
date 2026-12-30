import {
  IconAlertOctagon,
  IconBell,
  IconCheck,
  IconDownload,
  IconEdit,
  IconLanguage,
  IconLanguageOff,
  IconMessageLanguage,
} from '@tabler/icons-react';
import { humanize, languageName } from '~/lib/format.ts';
import type { Outputs } from '~/lib/types.ts';
import { type EventStyle, POST_EVENTS } from '@/reports/postEvents.ts';
import { ACTION_TEXT } from '@/settings/actionText.ts';
import { type LoggedField, loggedField } from './fields.ts';

export type ActivityList = Outputs['activity']['list'];

export type ActivityRow = ActivityList['items'][number];

type Action = ActivityRow['action'];

/** Each action's icon and colour: a post's as its writer's history shows it. */
export const ACTION_STYLES: Record<Action, EventStyle> = {
  ...POST_EVENTS,
  changed: { icon: IconEdit },
  translated: { icon: IconMessageLanguage },
  language_added: { icon: IconLanguage },
  language_removed: { icon: IconLanguageOff },
  notified: { icon: IconBell },
  approved: { icon: IconCheck, tone: 'text-success-text' },
  marked_spam: { icon: IconAlertOctagon, tone: 'text-warning-text' },
  downloaded: { icon: IconDownload },
};

/** What happened, as English source text. */
export const ACTION_LABELS: Record<Action, string> = {
  created: 'Created',
  changed: 'Changed',
  published: 'Published',
  unpublished: 'Moved back to draft',
  scheduled: 'Scheduled',
  archived: 'Archived',
  trashed: 'Moved to trash',
  restored: 'Restored',
  deleted: 'Deleted forever',
  slug_changed: 'Address changed',
  review_requested: 'Sent for review',
  review_withdrawn: 'Review taken back',
  review_accepted: 'Review taken on',
  sent_back: 'Sent back',
  translated: 'Translated',
  language_added: 'Language added',
  language_removed: 'Language removed',
  notified: 'Sent to subscribers',
  approved: 'Approved',
  marked_spam: 'Marked as spam',
  downloaded: 'Downloaded as a ZIP',
};

/** What each entry can be about, as English source text. */
export const OBJECT_LABELS: Record<ActivityRow['objectType'], string> = {
  post: 'Post',
  page: 'Page',
  category: 'Category',
  tag: 'Tag',
  menu: 'Menu entry',
  menuList: 'Menu',
  website: 'Website',
  banner: 'Banner',
  bannerPlacement: 'Banner placement',
  postType: 'Post type',
  fieldGroup: 'Custom fields',
  spellingWord: 'Dictionary word',
  role: 'Role',
  member: 'Member',
  redirect: 'Redirect',
  comment: 'Comment',
  file: 'File',
  fileFolder: 'Folder',
};

/** What the log's lines are worded with. */
export interface ActivityWords {
  t: (text: string, values?: Record<string, string>) => string;
  /** The names of the records changed values point at, by id (`activity.list`). */
  names: ActivityList['names'];
  /** A team member's name; undefined for someone who isn't one. */
  memberName: (id: string) => string | undefined;
  dateTime: (value: string) => string;
}

/** Nothing: a field left empty. */
const EMPTY = '—';

/** One value in words, or null when the log can't say what it is, such as a customer's id. */
const textValue = (
  value: string,
  { kind, choices }: LoggedField,
  { t, names, memberName, dateTime }: ActivityWords,
): string | null => {
  if (choices) return t(choices[value] ?? humanize(value));

  switch (kind) {
    case 'choice':
      return t(humanize(value));
    case 'date':
      return dateTime(value);
    case 'language':
      return t(languageName(value));
    case 'member':
      return memberName(value) ?? null;
    case 'permission':
      return t(ACTION_TEXT[value]?.label ?? value);
    case 'record':
      // Posts' own type is no record of the website's.
      return names[value] ?? t(value === 'post' ? 'Post' : 'Deleted');
    case 'hidden':
      return null;
    default:
      return value;
  }
};

const valueText = (value: unknown, field: LoggedField, words: ActivityWords): string | null => {
  if (value === null || value === undefined || value === '') return EMPTY;

  if (typeof value === 'boolean') return words.t(value ? 'On' : 'Off');

  if (typeof value === 'number') return String(value);

  if (typeof value === 'string') return textValue(value, field, words);

  if (!Array.isArray(value)) return null;

  const items = value.map((item: unknown) => valueText(item, field, words));

  if (items.includes(null)) return null;

  return items.join(', ') || EMPTY;
};

/** A changed field, and its value before and after when the log keeps them. */
const fieldText = (
  { objectType, before, after }: ActivityRow,
  name: string,
  words: ActivityWords,
): string => {
  const field = loggedField(objectType, name) ?? { label: humanize(name) };
  const label = words.t(field.label);

  // Long values are left out of the log.
  if (before === null && after === null) return label;

  const from = valueText(before, field, words);
  const to = valueText(after, field, words);

  return from === null || to === null ? label : `${label}: ${from} → ${to}`;
};

/** An action's facts: a language, a time, an address, an editor's note or how many files. */
const detailText = ({ action, details }: ActivityRow, { t, dateTime }: ActivityWords): string => {
  const { language, at, from, to, note, created, files } = details;

  if (language) return t(languageName(language));

  if (action === 'scheduled' && at) return `${t('Publish time')}: ${dateTime(at)}`;

  if (action === 'slug_changed' && from && to) return `${t('Address')}: ${from} → ${to}`;

  if (note) return note;

  if (files) return t('{{total}} files', { total: files });

  return created ? t('{{people}} subscribers', { people: created }) : '';
};

/** What changed, in one line: the field, before and after; empty when the action says it all. */
export const changeText = (entry: ActivityRow, words: ActivityWords): string => {
  const { field, details } = entry;
  const { added, removed, changed } = details;

  if (field === 'blocks' && added && removed && changed) {
    const blocks = words.t('{{added}} added, {{removed}} removed, {{changed}} changed', {
      added,
      removed,
      changed,
    });

    return `${words.t('Blocks')}: ${blocks}`;
  }

  return field ? fieldText(entry, field, words) : detailText(entry, words);
};

/** The record's name as it was then; a member's is core's. */
export const nameOf = (
  { objectType, objectId, objectName }: ActivityRow,
  { t, memberName }: ActivityWords,
) => {
  if (objectType === 'member') return memberName(objectId) ?? t('Member');

  return objectName || t('Untitled');
};

/** The members an entry names: who did it, and those in it. */
export const membersIn = ({
  userId,
  objectType,
  objectId,
  field,
  before,
  after,
}: ActivityRow): string[] => {
  const values: unknown[] =
    field && loggedField(objectType, field)?.kind === 'member' ? [before, after].flat() : [];

  return [userId, objectType === 'member' ? objectId : null, ...values].filter(
    (id): id is string => typeof id === 'string' && id !== '',
  );
};
