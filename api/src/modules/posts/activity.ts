import { EVENTS, TIMELINES } from '#/events.ts';
import type { Tx } from '#/db/client.ts';
import { type EventInput, publishEvents } from '#/db/core-functions.ts';
import type { PostStatus } from '#/db/enums.ts';
import type { posts } from '#/db/schema/posts.ts';
import {
  about,
  type Actor,
  changedFields,
  named,
  type RecordEvent,
  type TrackedField,
} from '../activity.ts';

// What happens to a post, published in the transaction that changes it, on the post's timeline
// (`content.post`). A post a customer wrote names them, so its creation, status changes and
// deletion show on the customer's timeline too. Every event names the post's website, slug and
// status, so a website's server that follows them by webhook refreshes its own pages only, and
// only for a post that is or was live (a status event's `before` is the status it left).

type PostRow = Omit<typeof posts.$inferSelect, 'orgId' | 'searchVector' | 'retiredReactions'>;

type PostRef = Pick<
  PostRow,
  'id' | 'websiteId' | 'slug' | 'title' | 'status' | 'authorKind' | 'authorId'
>;

/** The post's own page in erxes. */
const postLink = (id: string) => `/content/post/${encodeURIComponent(id)}`;

const subjectOf = (post: PostRef) =>
  post.authorKind === 'customer' && post.authorId
    ? { subjectType: 'customer' as const, subjectId: post.authorId }
    : {};

const aboutPost = (actor: Actor, post: PostRef, event: RecordEvent) =>
  about(
    actor,
    { type: TIMELINES.post, id: post.id, link: postLink(post.id) },
    {
      postId: post.id,
      websiteId: post.websiteId,
      slug: post.slug,
      title: post.title,
      status: post.status,
    },
    event,
  );

const FIELDS: readonly TrackedField<keyof PostRow>[] = [
  { key: 'title', label: 'title' },
  { key: 'slug', label: 'slug' },
  { key: 'content', label: 'content', values: false },
  { key: 'excerpt', label: 'excerpt', values: false },
  { key: 'type', label: 'type' },
  { key: 'authorId', label: 'author' },
  // An imported post's byline, which choosing an author drops.
  { key: 'authorName', label: 'byline' },
  { key: 'categoryIds', label: 'categories' },
  { key: 'tagIds', label: 'tags' },
  { key: 'featured', label: 'featured' },
  { key: 'scheduledAt', label: 'publish time' },
  { key: 'publishedAt', label: 'publish date' },
  { key: 'archiveAt', label: 'archive time' },
  { key: 'seoTitle', label: 'SEO title' },
  { key: 'seoDescription', label: 'SEO description' },
  { key: 'seoKeywords', label: 'SEO keywords' },
  { key: 'seoImage', label: 'SEO image', values: false },
  { key: 'reactions', label: 'reactions' },
  { key: 'commentsOpen', label: 'comments' },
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

/** The event a post entering `status` publishes. */
const STATUS = {
  published: { type: EVENTS.postPublished, summary: (title: string) => `Published ${title}` },
  scheduled: { type: EVENTS.postScheduled, summary: (title: string) => `Scheduled ${title}` },
  archived: { type: EVENTS.postArchived, summary: (title: string) => `Archived ${title}` },
  draft: {
    type: EVENTS.postUnpublished,
    summary: (title: string) => `Moved ${title} back to draft`,
  },
} as const satisfies Record<PostStatus, { type: string; summary: (title: string) => string }>;

const statusEvent = (
  actor: Actor,
  post: PostRef & Pick<PostRow, 'status' | 'scheduledAt'>,
  before: PostStatus,
): EventInput => {
  const { type, summary } = STATUS[post.status];

  return aboutPost(actor, post, {
    type,
    summary: summary(named(post.title)),
    payload: { status: post.status, before, scheduledAt: post.scheduledAt?.toISOString() ?? null },
    ...subjectOf(post),
  });
};

/** A member's, a website's or a customer's new post; `copiedFrom` when it is a copy. */
export const publishPostCreated = (
  tx: Tx,
  actor: Actor,
  post: PostRow,
  copiedFrom?: Pick<PostRow, 'id' | 'title'>,
) =>
  publishEvents(tx, [
    copiedFrom
      ? aboutPost(actor, post, {
          type: EVENTS.postCopied,
          summary: `Copied from ${named(copiedFrom.title)}`,
          payload: { sourceId: copiedFrom.id, status: post.status },
        })
      : aboutPost(actor, post, {
          type: EVENTS.postCreated,
          summary: `Created post ${named(post.title)}`,
          payload: {
            status: post.status,
            authorKind: post.authorKind,
            scheduledAt: post.scheduledAt?.toISOString() ?? null,
          },
          ...subjectOf(post),
        }),
  ]);

const fieldSummary = (
  change: { field: string; label: string },
  before: PostRow,
  after: PostRow,
) => {
  if (change.field === 'title') return `Renamed ${named(before.title)} to ${named(after.title)}`;

  if (change.field === 'featured') {
    return `${after.featured ? 'Featured' : 'Stopped featuring'} ${named(after.title)}`;
  }

  return `Changed the ${change.label} of ${named(after.title)}`;
};

/** One event per changed field, then the status change, then each language translated. */
export const publishPostChanged = (
  tx: Tx,
  actor: Actor,
  before: PostRow,
  after: PostRow,
  translatedInto: string[] = [],
) =>
  publishEvents(tx, [
    ...changedFields(before, after, FIELDS)
      // A post's first publish date comes with going live, which its status event tells.
      .filter(({ field }) => field !== 'publishedAt' || before.publishedAt !== null)
      .map(({ label, ...payload }) =>
        aboutPost(actor, after, {
          type: EVENTS.postChanged,
          summary: fieldSummary({ field: payload.field, label }, before, after),
          payload,
        }),
      ),
    ...(before.status === after.status ? [] : [statusEvent(actor, after, before.status)]),
    ...postTranslated(actor, after, translatedInto),
  ]);

/** The posts whose status moved, as `setStatus` and the schedule move them. */
export const publishStatuses = (
  tx: Tx,
  actor: Actor,
  moved: { before: PostStatus; post: PostRef & Pick<PostRow, 'status' | 'scheduledAt'> }[],
) =>
  publishEvents(
    tx,
    moved
      .filter(({ before, post }) => before !== post.status)
      .map(({ before, post }) => statusEvent(actor, post, before)),
  );

const postTranslated = (actor: Actor, post: PostRef, languages: string[]) =>
  [...new Set(languages)].map((language) =>
    aboutPost(actor, post, {
      type: EVENTS.postTranslated,
      summary: `Translated ${named(post.title)} into ${language}`,
      payload: { language },
    }),
  );

export const publishPostTranslated = (tx: Tx, actor: Actor, post: PostRef, languages: string[]) =>
  publishEvents(tx, postTranslated(actor, post, languages));

/** Comments that readers now see on the posts, so a website's server refreshes them. */
export const publishPostsCommented = (
  tx: Tx,
  actor: Actor,
  shown: { id: string; websiteId: string; postId: string; postTitle: string; authorName: string }[],
) =>
  publishEvents(
    tx,
    shown.map(({ id, websiteId, postId, postTitle, authorName }) =>
      about(
        actor,
        { type: TIMELINES.post, id: postId, link: postLink(postId) },
        { postId, websiteId, title: postTitle },
        {
          type: EVENTS.postCommented,
          summary: `New comment on ${named(postTitle)}`,
          payload: { commentId: id, authorName },
        },
      ),
    ),
  );

/** The post went to its subscribers when it went live; `created` is how many got it. */
export const publishPostNotified = (tx: Tx, actor: Actor, post: PostRef, created: number) =>
  publishEvents(tx, [
    aboutPost(actor, post, {
      type: EVENTS.postNotified,
      summary: `Sent ${named(post.title)} to ${created} subscribers`,
      payload: { created },
    }),
  ]);

/**
 * Posts moved to the Trash, or back from it. A website's server hears of it: a live post leaves
 * its pages (or returns to them) though its status stays.
 */
export const publishPostsTrashed = (tx: Tx, actor: Actor, moved: PostRef[], restored = false) =>
  publishEvents(
    tx,
    moved.map((post) =>
      aboutPost(actor, post, {
        type: restored ? EVENTS.postRestored : EVENTS.postTrashed,
        summary: `${restored ? 'Restored' : 'Moved'} ${named(post.title)} ${restored ? 'from' : 'to'} the Trash`,
        ...subjectOf(post),
      }),
    ),
  );

export const publishPostsDeleted = (tx: Tx, actor: Actor, deleted: PostRef[]) =>
  publishEvents(
    tx,
    deleted.map((post) =>
      aboutPost(actor, post, {
        type: EVENTS.postDeleted,
        summary: `Deleted post ${named(post.title)}`,
        ...subjectOf(post),
      }),
    ),
  );
