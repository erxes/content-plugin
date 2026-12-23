import { Body, Excerpt } from '../body.ts';
import { ORPCError } from '@orpc/server';
import { and, eq, inArray, max } from 'drizzle-orm';
import { Tokenizer } from 'htmlparser2';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { type AUTHOR_KINDS, POST_STATUSES, REACTIONS, type PostStatus } from '#/db/enums.ts';
import { categories, posts, tags } from '#/db/schema/posts.ts';
import type { Website } from '../access.ts';
import { Attachment } from '#/db/schema/shapes.ts';
import { Ids, MediaInput, SlugInput } from '../inputs.ts';
import { createSlug, freeSlug } from '../slugs.ts';
import {
  saveTranslations,
  splitChange,
  TranslationInput,
  upsertTranslation,
} from '../translations/fields.ts';
import { reviewEnded } from '../reviews/notices.ts';
import { live } from '../trash/live.ts';
import { FILE_ID } from '../public/file-urls.ts';
import { queueWatermark } from '../watermarks/job.ts';
import { creditTo } from './authors.ts';
import { queueNotify } from './notify.ts';
import { postColumns, typeIdOf } from './query.ts';
import { queueSettle } from './schedule.ts';

export const PostFields = MediaInput.extend({
  /** `post`, or the code of one of the website's post types. */
  type: z.string().trim().min(1).max(100).optional(),
  title: z.string().trim().max(1000).optional(),
  slug: SlugInput.optional(),
  content: Body.optional(),
  excerpt: Excerpt.optional(),
  status: z.enum(POST_STATUSES).optional(),
  categoryIds: Ids.optional(),
  tagIds: Ids.optional(),
  featured: z.boolean().optional(),
  /** Off: the website's watermark leaves the thumbnail as it is. */
  thumbnailWatermark: z.boolean().optional(),
  /** The core files of images in the body or gallery the website's watermark leaves as they are. */
  watermarkOff: z.array(z.string().regex(FILE_ID)).max(1000).optional(),
  scheduledAt: z.coerce.date().nullable().optional(),
  /** When a published post went live, for one dated back; not a time to come, which is `scheduledAt`. */
  publishedAt: z.coerce.date().optional(),
  archiveAt: z.coerce.date().nullable().optional(),
  seoTitle: z.string().max(1000).optional(),
  seoDescription: z.string().max(5000).optional(),
  seoKeywords: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
  seoImage: Attachment.nullable().optional(),
  /** Null: the website's `postReactions`; empty: none. */
  reactions: z.array(z.enum(REACTIONS)).max(REACTIONS.length).nullable().optional(),
  /** Send it to the customers who follow the website or its categories when it first goes live. */
  notifySubscribers: z.boolean().optional(),
  /** Other languages to save with the post. */
  translations: z.array(TranslationInput).max(50).optional(),
});

export type PostFields = z.infer<typeof PostFields>;

export interface Author {
  kind: (typeof AUTHOR_KINDS)[number];
  /** The member's or customer's id; null for the website itself. */
  id: string | null;
}

const EXCERPT_LENGTH = 100;

/** Tags that end a run of text, so the words on either side stay apart. */
const BREAKS = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'br',
  'caption',
  'dd',
  'details',
  'div',
  'dl',
  'dt',
  'fieldset',
  'figcaption',
  'figure',
  'footer',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'legend',
  'li',
  'main',
  'nav',
  'ol',
  'option',
  'p',
  'pre',
  'section',
  'summary',
  'table',
  'td',
  'th',
  'tr',
  'ul',
]);

/** Tags whose text a reader never sees. */
const HIDDEN = new Set(['script', 'style', 'template', 'noscript']);

const ignore = () => undefined;

/**
 * The first 100 characters of the content as plain text. The tokenizer reads tags and text in
 * one pass and keeps no tree or stack of open tags, so neither deep nesting nor stray closing
 * tags make it slower than the length of the HTML.
 */
export const excerptOf = (html: string) => {
  const parts: string[] = [];
  let hidden = 0;
  const tagAt = (start: number, end: number) => html.slice(start, end).toLowerCase();

  const tokenizer = new Tokenizer(
    { decodeEntities: true },
    {
      onopentagname: (start, end) => {
        const tag = tagAt(start, end);

        if (HIDDEN.has(tag)) hidden += 1;
        else if (BREAKS.has(tag)) parts.push(' ');
      },
      onclosetag: (start, end) => {
        const tag = tagAt(start, end);

        if (HIDDEN.has(tag)) hidden = Math.max(0, hidden - 1);
        else if (BREAKS.has(tag)) parts.push(' ');
      },
      ontext: (start, end) => {
        if (hidden === 0) parts.push(html.slice(start, end));
      },
      ontextentity: (codepoint) => {
        if (hidden === 0) parts.push(String.fromCodePoint(codepoint));
      },
      onattribdata: ignore,
      onattribentity: ignore,
      onattribend: ignore,
      onattribname: ignore,
      oncdata: ignore,
      oncomment: ignore,
      ondeclaration: ignore,
      onend: ignore,
      onopentagend: ignore,
      onprocessinginstruction: ignore,
      onselfclosingtag: ignore,
    },
  );

  tokenizer.write(html);
  tokenizer.end();

  const text = parts.join('').replaceAll(/\s+/gu, ' ').trim();

  return text.length > EXCERPT_LENGTH ? `${text.slice(0, EXCERPT_LENGTH)}...` : text;
};

/** Categories and tags must be the website's own, and out of the Trash. */
export const checkTerms = async (
  tx: Tx,
  websiteId: string,
  fields: Pick<PostFields, 'categoryIds' | 'tagIds'>,
) => {
  const check = async (table: typeof categories | typeof tags, ids: string[], label: string) => {
    const unique = [...new Set(ids)];

    if (!unique.length) return;

    const found = await tx
      .select({ id: table.id })
      .from(table)
      .where(and(eq(table.websiteId, websiteId), inArray(table.id, unique), live(table)));

    if (found.length !== unique.length) {
      throw new ORPCError('BAD_REQUEST', { message: `A ${label} is not on this website` });
    }
  };

  await Promise.all([
    check(categories, fields.categoryIds ?? [], 'category'),
    check(tags, fields.tagIds ?? [], 'tag'),
  ]);
};

/** A clock a minute ahead of the server's still dates a post now. */
const CLOCK_SKEW_MS = 60_000;

/** Statuses a post leaves to go live: it takes the time it goes live, not when it was first live. */
const GOES_LIVE_FROM = new Set<PostStatus>(['draft', 'scheduled']);

/**
 * When a published post went live: the time asked, else now when it goes live from a draft or a
 * schedule, else when it first did. A live post that is edited, or an archived one brought back,
 * keeps its date. Other statuses keep theirs; a time to come is a schedule.
 */
const publishedAtFor = (
  status: PostStatus,
  before: Pick<Existing, 'status' | 'publishedAt'> | null,
  asked: Date | undefined,
) => {
  if (status !== 'published') return {};

  if (asked && asked.getTime() > Date.now() + CLOCK_SKEW_MS) {
    throw new ORPCError('BAD_REQUEST', { message: 'To publish later, schedule the post' });
  }

  if (asked) return { publishedAt: asked };

  return before?.publishedAt && !GOES_LIVE_FROM.has(before.status)
    ? {}
    : { publishedAt: new Date() };
};

/**
 * Creates a post on a locked website (`openWebsite(..., { lock: true })`):
 * its number is the website's next, its slug the first free one from the slug
 * or the title, and an empty excerpt is taken from the content.
 */
export const createPost = async (
  tx: Tx,
  website: Website,
  {
    translations,
    type: _code,
    publishedAt,
    ...fields
  }: PostFields & { title: string; status: PostStatus },
  author: Author,
  /** `post`, or a post type's id from `typeIdOf`. */
  typeId = 'post',
) => {
  await checkTerms(tx, website.id, fields);

  const [last] = await tx
    .select({ number: max(posts.number) })
    .from(posts)
    .where(eq(posts.websiteId, website.id));

  const slug = await freeSlug(tx, posts, website.id, createSlug(fields.slug || fields.title));

  const [post] = await tx
    .insert(posts)
    .values({
      ...fields,
      orgId: website.orgId,
      websiteId: website.id,
      type: typeId,
      number: (last?.number ?? 0) + 1,
      slug,
      excerpt: fields.excerpt || (fields.content ? excerptOf(fields.content) : ''),
      authorKind: author.kind,
      authorId: author.id,
      featuredAt: fields.featured ? new Date() : null,
      ...publishedAtFor(fields.status, null, publishedAt),
    })
    .returning(postColumns);

  if (!post) throw new ORPCError('INTERNAL_SERVER_ERROR');

  const target = {
    orgId: website.orgId,
    websiteId: website.id,
    objectType: 'post' as const,
    objectId: post.id,
  };

  await saveTranslations(tx, target, translations ?? [], website.language);
  await queueNotify(tx, website.orgId, post, false);
  await queueSettle(tx, website.orgId, post);
  await queueWatermark(tx, website.orgId, post);

  return post;
};

type Existing = Pick<
  typeof posts.$inferSelect,
  'id' | 'status' | 'excerpt' | 'publishedAt' | 'featured'
>;

/**
 * Changes a post in `language`: in the default language the post itself,
 * in another its translation, plus the columns that aren't translated.
 */
export const updatePost = async (
  tx: Tx,
  website: Website,
  existing: Existing,
  {
    translations,
    type,
    authorId,
    publishedAt,
    ...fields
  }: PostFields & {
    /** A member to credit it to, or null for none; the author belongs to the post, not to a language. */
    authorId?: string | null;
  },
  language: string,
) => {
  await checkTerms(tx, website.id, fields);

  const { base, translated } = splitChange('post', fields, language, website.language);

  const target = {
    orgId: website.orgId,
    websiteId: website.id,
    objectType: 'post' as const,
    objectId: existing.id,
  };

  if (translated) await upsertTranslation(tx, target, { language, ...translated });

  const slug =
    base.slug === undefined
      ? undefined
      : await freeSlug(
          tx,
          posts,
          website.id,
          createSlug(base.slug || base.title || 'untitled'),
          existing.id,
        );

  const excerpt =
    base.content && !base.excerpt && !existing.excerpt ? excerptOf(base.content) : base.excerpt;

  const featured =
    base.featured === undefined || base.featured === existing.featured
      ? {}
      : { featuredAt: base.featured ? new Date() : null };

  const [post] = await tx
    .update(posts)
    .set({
      ...base,
      updatedAt: new Date(),
      ...(type ? { type: await typeIdOf(tx, website.id, type) } : {}),
      ...(slug ? { slug } : {}),
      ...(excerpt === undefined ? {} : { excerpt }),
      ...featured,
      ...creditTo(authorId),
      ...publishedAtFor(base.status ?? existing.status, existing, publishedAt),
      ...reviewEnded(base.status),
    })
    .where(eq(posts.id, existing.id))
    .returning(postColumns);

  if (!post) throw new ORPCError('NOT_FOUND', { message: 'No such post' });

  await saveTranslations(
    tx,
    target,
    (translations ?? []).filter((t) => t.language !== language),
    website.language,
  );
  await queueNotify(tx, website.orgId, post, existing.publishedAt !== null);
  await queueSettle(tx, website.orgId, post);
  await queueWatermark(tx, website.orgId, post);

  return post;
};
