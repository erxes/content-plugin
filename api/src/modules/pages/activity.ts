import { EVENTS, TIMELINES } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { type EventInput, publishEvents } from '#/db/core-functions.ts';
import type { pages } from '#/db/schema/pages.ts';
import {
  about,
  type Actor,
  changedFields,
  named,
  type RecordEvent,
  type TrackedField,
} from '../activity.ts';

// What happens to a page, published in the transaction that changes it, on the page's
// timeline (`content.page`).

type PageRow = Omit<typeof pages.$inferSelect, 'orgId'>;

type PageRef = Pick<PageRow, 'id' | 'name' | 'websiteId'>;

/** The page's editor in erxes. */
const pageLink = (page: Pick<PageRow, 'id' | 'websiteId'>) =>
  `/content/cms/${encodeURIComponent(page.websiteId)}/pages/detail/${encodeURIComponent(page.id)}`;

const aboutPage = (actor: Actor, page: PageRef, event: RecordEvent) =>
  about(
    actor,
    { type: TIMELINES.page, id: page.id, link: pageLink(page) },
    { pageId: page.id, websiteId: page.websiteId, name: page.name },
    event,
  );

const FIELDS: readonly TrackedField<keyof PageRow>[] = [
  { key: 'name', label: 'name' },
  { key: 'slug', label: 'slug' },
  { key: 'description', label: 'description', values: false },
  { key: 'content', label: 'content', values: false },
  { key: 'layout', label: 'layout' },
  { key: 'status', label: 'status' },
  { key: 'coverImage', label: 'cover image' },
  { key: 'parentId', label: 'parent page' },
  { key: 'thumbnail', label: 'thumbnail', values: false },
  { key: 'images', label: 'images', values: false },
  { key: 'video', label: 'video', values: false },
  { key: 'audio', label: 'audio', values: false },
  { key: 'documents', label: 'documents', values: false },
  { key: 'attachments', label: 'attachments', values: false },
  { key: 'pdfAttachment', label: 'PDF', values: false },
  { key: 'videoUrl', label: 'video URL' },
  { key: 'customFieldsData', label: 'custom fields', values: false },
];

const PUBLISHED = 'published';

export const publishPageCreated = (tx: Tx, actor: Actor, page: PageRow) =>
  publishEvents(tx, [
    aboutPage(actor, page, {
      type: EVENTS.pageCreated,
      summary: `Created page ${named(page.name)}`,
      payload: { status: page.status },
    }),
  ]);

/** A status change to or from `published` is its own event; any other is an edit. */
const fieldEvent = (
  actor: Actor,
  before: PageRow,
  after: PageRow,
  { label, ...payload }: ReturnType<typeof changedFields<keyof PageRow>>[number],
): EventInput => {
  if (payload.field === 'status' && (after.status === PUBLISHED || before.status === PUBLISHED)) {
    const published = after.status === PUBLISHED;

    return aboutPage(actor, after, {
      type: published ? EVENTS.pagePublished : EVENTS.pageUnpublished,
      summary: `${published ? 'Published' : 'Unpublished'} ${named(after.name)}`,
      payload: { status: after.status, before: before.status },
    });
  }

  return aboutPage(actor, after, {
    type: EVENTS.pageChanged,
    summary:
      payload.field === 'name'
        ? `Renamed ${named(before.name)} to ${named(after.name)}`
        : `Changed the ${label} of ${named(after.name)}`,
    payload,
  });
};

const plural = (count: number) => `${count} block${count === 1 ? '' : 's'}`;

/** Blocks added, removed and changed, by their ids. */
const blocksEvent = (actor: Actor, before: PageRow, after: PageRow): EventInput[] => {
  const old = new Map(before.pageItems.map((item) => [item.id, JSON.stringify(item)]));
  const ids = new Set(after.pageItems.map((item) => item.id));
  const added = after.pageItems.filter((item) => !old.has(item.id)).length;
  const removed = [...old.keys()].filter((id) => !ids.has(id)).length;

  const changed = after.pageItems.filter(
    (item) => old.has(item.id) && old.get(item.id) !== JSON.stringify(item),
  ).length;

  const parts = [
    added ? `${plural(added)} added` : '',
    removed ? `${plural(removed)} removed` : '',
    changed ? `${plural(changed)} changed` : '',
  ].filter(Boolean);

  if (!parts.length) return [];

  return [
    aboutPage(actor, after, {
      type: EVENTS.pageBlocksChanged,
      summary: `Changed the blocks of ${named(after.name)}: ${parts.join(', ')}`,
      payload: { added, removed, changed, count: after.pageItems.length },
    }),
  ];
};

const pageTranslated = (actor: Actor, page: PageRef, languages: string[]) =>
  languages.map((language) =>
    aboutPage(actor, page, {
      type: EVENTS.pageTranslated,
      summary: `Translated ${named(page.name)} into ${language}`,
      payload: { language },
    }),
  );

/** One event per changed field, then the blocks, then each language translated. */
export const publishPageChanged = (
  tx: Tx,
  actor: Actor,
  before: PageRow,
  after: PageRow,
  translatedInto: string[],
) =>
  publishEvents(tx, [
    ...changedFields(before, after, FIELDS).map((change) =>
      fieldEvent(actor, before, after, change),
    ),
    ...blocksEvent(actor, before, after),
    ...pageTranslated(actor, after, translatedInto),
  ]);

export const publishPageTranslated = (tx: Tx, actor: Actor, page: PageRef, languages: string[]) =>
  publishEvents(tx, pageTranslated(actor, page, languages));

export const publishPageDeleted = (tx: Tx, actor: Actor, page: PageRef) =>
  publishEvents(tx, [
    aboutPage(actor, page, {
      type: EVENTS.pageDeleted,
      summary: `Deleted page ${named(page.name)}`,
    }),
  ]);

/** Pages back from the Trash: a published one returns to the website. */
export const publishPagesRestored = (
  tx: Tx,
  actor: Actor,
  restored: (PageRef & Pick<PageRow, 'status'>)[],
) =>
  publishEvents(
    tx,
    restored.map((page) =>
      aboutPage(actor, page, {
        type: EVENTS.pageRestored,
        summary: `Restored page ${named(page.name)} from the Trash`,
        payload: { status: page.status },
      }),
    ),
  );
