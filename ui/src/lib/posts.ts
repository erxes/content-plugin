import { z } from 'zod';
import { valuesOf } from './customFields.ts';
import { MediaSchema, mediaOf, noMedia } from './media.ts';
import { plainText } from './revisions.ts';
import type { Inputs, Outputs } from './types.ts';

export type Post = Outputs['posts']['get']['post'];

type PostStatus = Post['status'];

type Reaction = Post['reactions'][number];

export const POST_STATUSES: PostStatus[] = ['draft', 'published', 'scheduled', 'archived'];

export const REACTIONS: Reaction[] = ['like', 'love', 'haha', 'wow', 'sad', 'angry', 'happy'];

const oneOf = <T extends string>(values: readonly T[]) =>
  z.custom<T>((value) => values.some((item) => item === value));

/** The editor's state: text fields as typed, dates as local `yyyy-MM-ddTHH:mm` values. */
const PostDraftFields = z.object({
  title: z.string(),
  slug: z.string(),
  content: z.string(),
  excerpt: z.string(),
  status: oneOf(POST_STATUSES),
  type: z.string(),
  categoryIds: z.array(z.string()),
  tagIds: z.array(z.string()),
  featured: z.boolean(),
  notifySubscribers: z.boolean(),
  scheduledAt: z.string(),
  archiveAt: z.string(),
  seoTitle: z.string(),
  seoDescription: z.string(),
  reactions: z.array(oneOf(REACTIONS)),
  /** The member it is credited to; empty for a customer's post or one with no member author. */
  authorId: z.string(),
  /** Custom field values by field id, as their controls hold them. */
  custom: z.record(z.string(), z.unknown()),
  ...MediaSchema,
});

export type PostDraft = z.infer<typeof PostDraftFields>;

/** A new post's draft, credited to `authorId`, the member writing it. */
export const emptyDraft = (status: PostStatus = 'draft', authorId = ''): PostDraft => ({
  authorId,
  title: '',
  slug: '',
  content: '',
  excerpt: '',
  status,
  type: 'post',
  categoryIds: [],
  tagIds: [],
  featured: false,
  notifySubscribers: true,
  scheduledAt: '',
  archiveAt: '',
  seoTitle: '',
  seoDescription: '',
  reactions: [],
  custom: {},
  ...noMedia,
});

const pad = (value: number) => String(value).padStart(2, '0');

/** A date as a local `yyyy-MM-ddTHH:mm` value, as `DateTimeField` holds it. */
export const toLocalInput = (value: Date | string | null) => {
  if (!value) return '';

  const date = new Date(value);

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/** A `DateTimeField` value as a date, or null when it is empty. */
export const fromLocalInput = (value: string) => (value ? new Date(value) : null);

/** The draft of a saved post; `type` is the post type's code, or `post`. */
export const draftOf = (post: Post, typeCode: string): PostDraft => ({
  title: post.title,
  slug: post.slug,
  content: post.content,
  excerpt: post.excerpt,
  status: post.status,
  type: typeCode,
  categoryIds: post.categoryIds,
  tagIds: post.tagIds,
  featured: post.featured,
  notifySubscribers: post.notifySubscribers,
  scheduledAt: toLocalInput(post.scheduledAt),
  archiveAt: toLocalInput(post.archiveAt),
  seoTitle: post.seoTitle,
  seoDescription: post.seoDescription,
  reactions: post.reactions,
  authorId: post.authorKind === 'member' ? (post.authorId ?? '') : '',
  custom: valuesOf(post.customFieldsData),
  ...mediaOf(post),
});

type Fields = Omit<Inputs['posts']['update'], 'id' | 'language'>;

/** What the API takes for the default language. An empty slug or excerpt lets the API derive it. */
export const fieldsOf = (draft: PostDraft): Fields & { title: string } => ({
  title: draft.title.trim(),
  ...(draft.slug.trim() ? { slug: draft.slug.trim() } : {}),
  content: draft.content,
  ...(draft.excerpt.trim() ? { excerpt: draft.excerpt.trim() } : {}),
  status: draft.status,
  type: draft.type,
  categoryIds: draft.categoryIds,
  tagIds: draft.tagIds,
  featured: draft.featured,
  notifySubscribers: draft.notifySubscribers,
  scheduledAt: draft.status === 'scheduled' ? fromLocalInput(draft.scheduledAt) : null,
  archiveAt: fromLocalInput(draft.archiveAt),
  seoTitle: draft.seoTitle,
  seoDescription: draft.seoDescription,
  reactions: draft.reactions,
  ...(draft.authorId ? { authorId: draft.authorId } : {}),
  ...mediaOf(draft),
});

/** What another language saves: only the text a translation holds. */
export const translatedFieldsOf = (draft: PostDraft) => ({
  title: draft.title.trim(),
  content: draft.content,
  excerpt: draft.excerpt.trim(),
});

/** The fields a draft can't be saved with, each with why (English source text). */
export type DraftProblems = Partial<Record<'title' | 'scheduledAt' | 'archiveAt', string>>;

/** Why the draft can't be saved yet, by field; empty when it can. */
export const draftProblems = (draft: PostDraft): DraftProblems => {
  const scheduled = draft.status === 'scheduled';

  return {
    ...(!draft.title.trim() && { title: 'Give the post a title' }),
    ...(scheduled && !draft.scheduledAt && { scheduledAt: 'Choose when to publish' }),
    ...(scheduled &&
      draft.scheduledAt &&
      draft.archiveAt &&
      new Date(draft.archiveAt) <= new Date(draft.scheduledAt) && {
        archiveAt: 'Archive after the post goes live',
      }),
  };
};

/** The editor's form: each of `draftProblems` shows under its field. */
export const PostDraftSchema = PostDraftFields.superRefine((draft, ctx) => {
  for (const [path, message] of Object.entries(draftProblems(draft))) {
    ctx.addIssue({ code: 'custom', path: [path], message });
  }
});

/** Words a reader gets through in a minute. */
const WORDS_PER_MINUTE = 200;

/** How many words a post's HTML has, and the whole minutes it takes to read, one at least. */
export const writingStats = (html: string) => {
  const words = plainText(html).split(/\s+/u).filter(Boolean).length;

  return { words, minutes: Math.max(1, Math.ceil(words / WORDS_PER_MINUTE)) };
};
