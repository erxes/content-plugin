import { z } from 'zod';
import type { Inputs, Outputs } from './types.ts';

export type Post = Outputs['posts']['get']['post'];

type PostStatus = Post['status'];

type Reaction = Post['reactions'][number];

export const POST_STATUSES: PostStatus[] = ['draft', 'published', 'scheduled', 'archived'];

export const REACTIONS: Reaction[] = ['like', 'love', 'haha', 'wow', 'sad', 'angry', 'happy'];

/** The editor's state: text fields as typed, dates as `datetime-local` values. */
export interface PostDraft {
  title: string;
  slug: string;
  content: string;
  excerpt: string;
  status: PostStatus;
  type: string;
  categoryIds: string[];
  tagIds: string[];
  featured: boolean;
  notifySubscribers: boolean;
  scheduledAt: string;
  archiveAt: string;
  seoTitle: string;
  seoDescription: string;
  thumbnailUrl: string;
  videoUrl: string;
  reactions: Reaction[];
}

export const emptyDraft = (status: PostStatus = 'draft'): PostDraft => ({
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
  thumbnailUrl: '',
  videoUrl: '',
  reactions: [],
});

const pad = (value: number) => String(value).padStart(2, '0');

/** A date as an `<input type="datetime-local">` value in local time. */
export const toLocalInput = (value: Date | string | null) => {
  if (!value) return '';

  const date = new Date(value);

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const fromLocalInput = (value: string) => (value ? new Date(value) : null);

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
  thumbnailUrl: post.thumbnail?.url ?? '',
  videoUrl: post.videoUrl,
  reactions: post.reactions,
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
  thumbnail: draft.thumbnailUrl.trim()
    ? { url: draft.thumbnailUrl.trim(), name: 'thumbnail' }
    : null,
  videoUrl: draft.videoUrl.trim(),
  reactions: draft.reactions,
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

const oneOf = <T extends string>(values: readonly T[]) =>
  z.custom<T>((value) => values.some((item) => item === value));

/** The editor's form: each of `draftProblems` shows under its field. */
export const PostDraftSchema: z.ZodType<PostDraft, PostDraft> = z
  .object({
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
    thumbnailUrl: z.string(),
    videoUrl: z.string(),
    reactions: z.array(oneOf(REACTIONS)),
  })
  .superRefine((draft, ctx) => {
    for (const [path, message] of Object.entries(draftProblems(draft))) {
      ctx.addIssue({ code: 'custom', path: [path], message });
    }
  });
