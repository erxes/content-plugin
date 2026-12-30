import { EVENTS, TIMELINES } from '#/events.ts';
import type { Tx } from '#/db/client.ts';
import { type Edit, publishEvents } from '#/db/core-functions.ts';
import type { websites } from '#/db/schema/websites.ts';
import {
  about,
  type Actor,
  changedFields,
  named,
  type RecordEvent,
  type TrackedField,
} from '../activity.ts';

// What happens to a website, published in the transaction that changes it, on the website's
// timeline (`content.website`): its settings and languages.

type WebsiteRow = Omit<typeof websites.$inferSelect, 'orgId'>;

type WebsiteRef = Pick<WebsiteRow, 'id' | 'name'>;

/** The website's record page in erxes. */
const websiteLink = (id: string) => `/content/record/website/${encodeURIComponent(id)}`;

const aboutWebsite = (actor: Actor, website: WebsiteRef, event: RecordEvent) =>
  about(
    actor,
    { type: TIMELINES.website, id: website.id, link: websiteLink(website.id) },
    { websiteId: website.id, name: website.name },
    event,
  );

/** The settings an edit is published for; `languages` has its own events. */
const FIELDS: readonly TrackedField<keyof WebsiteRow>[] = [
  { key: 'name', label: 'name' },
  { key: 'description', label: 'description', values: false },
  { key: 'domain', label: 'domain' },
  { key: 'publicUrl', label: 'public URL' },
  { key: 'previewUrl', label: 'preview address' },
  { key: 'metaTitle', label: 'meta title' },
  { key: 'shortTitle', label: 'short title' },
  { key: 'metaDescription', label: 'meta description' },
  { key: 'metaKeywords', label: 'meta keywords' },
  { key: 'metaImage', label: 'meta image', values: false },
  { key: 'siteLogo', label: 'logo', values: false },
  { key: 'favicon', label: 'favicon', values: false },
  { key: 'watermark', label: 'watermark', values: false },
  { key: 'googleTrackingId', label: 'Google tracking id' },
  { key: 'googleTagManagerId', label: 'Google Tag Manager id' },
  { key: 'customScripts', label: 'custom scripts', values: false },
  { key: 'defaultPostStatus', label: 'default post status' },
  { key: 'allowComments', label: 'comments' },
  { key: 'commentApproval', label: 'comment approval' },
  { key: 'guestComments', label: 'comments without signing in' },
  { key: 'spellCheck', label: 'spell check' },
  { key: 'postListPaging', label: 'post list paging' },
  { key: 'postListPerPage', label: 'posts per page' },
  { key: 'postDateline', label: 'dateline' },
  { key: 'kind', label: 'website type' },
  { key: 'bannersEnabled', label: 'banners' },
  { key: 'mediaEnabled', label: 'media library' },
  { key: 'postReactions', label: 'post reactions' },
  { key: 'language', label: 'default language' },
  { key: 'postUrlField', label: 'post address field' },
  { key: 'postUrlPrefix', label: 'post address prefix' },
  { key: 'languagePaths', label: 'languages in post addresses', values: false },
  { key: 'categoryUrl', label: 'category addresses' },
  { key: 'accessPolicy', label: 'access' },
  { key: 'memberIds', label: 'members' },
  { key: 'portalId', label: 'portal' },
  { key: 'portalAccess', label: 'portal access' },
  { key: 'portalApiEnabled', label: 'website API' },
];

export const publishWebsiteCreated = (tx: Tx, actor: Actor, website: WebsiteRow) =>
  publishEvents(tx, [
    aboutWebsite(actor, website, {
      type: EVENTS.websiteCreated,
      summary: `Created website ${named(website.name)}`,
      payload: { language: website.language },
    }),
  ]);

const missing = (from: string[], other: string[]) => from.filter((code) => !other.includes(code));

/** One event per changed setting, then each language added and removed. */
export const publishWebsiteChanged = (
  tx: Tx,
  actor: Actor,
  before: WebsiteRow,
  after: WebsiteRow,
) =>
  publishEvents(tx, [
    ...changedFields(before, after, FIELDS).map(({ label, ...payload }) =>
      aboutWebsite(actor, after, {
        type: EVENTS.websiteChanged,
        summary:
          payload.field === 'name'
            ? `Renamed ${named(before.name)} to ${named(after.name)}`
            : `Changed the ${label} of ${named(after.name)}`,
        payload,
      }),
    ),
    ...missing(after.languages, before.languages).map((language) =>
      aboutWebsite(actor, after, {
        type: EVENTS.websiteLanguageAdded,
        summary: `Added ${language} to ${named(after.name)}`,
        payload: { language },
      }),
    ),
    ...missing(before.languages, after.languages).map((language) =>
      aboutWebsite(actor, after, {
        type: EVENTS.websiteLanguageRemoved,
        summary: `Removed ${language} from ${named(after.name)}`,
        payload: { language },
      }),
    ),
  ]);

/** The website's structure: entries with no timeline of their own, as a timeline names them. */
const STRUCTURE = {
  category: 'category',
  tag: 'tag',
  menu: 'menu entry',
  menuList: 'menu',
} as const;

const STRUCTURE_ACTIONS = {
  created: 'Added',
  changed: 'Changed',
  deleted: 'Deleted',
  restored: 'Restored',
  translated: 'Translated',
} as const;

export interface StructureChange {
  objectType: keyof typeof STRUCTURE;
  objectId: string;
  /** The entry's name, or a menu entry's label. */
  objectName: string;
  action: keyof typeof STRUCTURE_ACTIONS;
  /** The language a translation was saved in. */
  language?: string;
  /** What a change changed, for the activity log. */
  edit?: Edit;
}

/**
 * A category, tag or menu entry was added, changed, deleted, restored or translated. They have no
 * timeline, so it goes on the website's: a website's server that follows events by webhook then
 * refreshes its menus and lists.
 */
export const publishStructureChanged = (
  tx: Tx,
  actor: Actor,
  website: WebsiteRef,
  changes: StructureChange[],
) =>
  publishEvents(
    tx,
    changes.map(({ language, edit, ...change }) =>
      aboutWebsite(actor, website, {
        type: EVENTS.websiteStructureChanged,
        edit,
        summary: `${STRUCTURE_ACTIONS[change.action]} the ${STRUCTURE[change.objectType]} ${named(change.objectName)}${language ? ` into ${language}` : ''}`,
        payload: { ...change, ...(language ? { language } : {}) },
      }),
    ),
  );
