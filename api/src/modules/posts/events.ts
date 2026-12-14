import type { Tx } from '#/db/client.ts';
import type { PostEventKind, PostStatus } from '#/db/enums.ts';
import { postEvents } from '#/db/schema/post-events.ts';

// What happened to posts, kept in content's own table for the reports' audit log and a
// writer's history; written in the transaction that makes the change. Core's activity events
// (`activity.ts`) are apart: they feed core's timelines and automations.

type EventPost = { id: string; websiteId: string; title: string };

type Timed = EventPost & { status: PostStatus; scheduledAt: Date | null };

export interface PostEvent {
  post: EventPost;
  kind: PostEventKind;
  details?: Record<string, string>;
}

/** The kind a post entering a status records; back to draft is `unpublished`. */
const STATUS_KINDS = {
  published: 'published',
  scheduled: 'scheduled',
  archived: 'archived',
  draft: 'unpublished',
} as const satisfies Record<PostStatus, PostEventKind>;

/** A post entering its status, from `from`; a scheduled one keeps its time. */
const statusEvent = (post: Timed, from: PostStatus): PostEvent => ({
  post,
  kind: STATUS_KINDS[post.status],
  details: {
    from,
    ...(post.status === 'scheduled' && post.scheduledAt
      ? { at: post.scheduledAt.toISOString() }
      : {}),
  },
});

/** Records the events as done by `userId`, or by core's jobs with null. */
export const recordPostEvents = async (
  tx: Tx,
  orgId: string,
  userId: string | null,
  events: PostEvent[],
) => {
  if (!events.length) return;

  await tx.insert(postEvents).values(
    events.map(({ post, kind, details = {} }) => ({
      orgId,
      websiteId: post.websiteId,
      postId: post.id,
      postTitle: post.title,
      kind,
      userId,
      details,
    })),
  );
};

/** One kind for each of the posts, as a bulk action records it. */
export const eventsFor = (kind: PostEventKind, posts: EventPost[]): PostEvent[] =>
  posts.map((post) => ({ post, kind }));

/** A new post: written, and its status unless it starts as a draft. */
export const createdEvents = (post: Timed): PostEvent[] => [
  { post, kind: 'created' },
  ...(post.status === 'draft' ? [] : [statusEvent(post, 'draft')]),
];

/** The posts whose status moved, as `setStatus` and the schedule move them. */
export const statusEvents = (moved: { before: PostStatus; post: Timed }[]): PostEvent[] =>
  moved
    .filter(({ before, post }) => before !== post.status)
    .map(({ before, post }) => statusEvent(post, before));

/** A saved post: its status and its address, when they changed. */
export const savedEvents = (
  before: { status: PostStatus; slug: string },
  after: Timed & { slug: string },
): PostEvent[] => [
  ...statusEvents([{ before: before.status, post: after }]),
  ...(before.slug === after.slug
    ? []
    : [
        {
          post: after,
          kind: 'slug_changed' as const,
          details: { from: before.slug, to: after.slug },
        },
      ]),
];
