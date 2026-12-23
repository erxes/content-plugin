import { escapeLike } from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { type AnyColumn, and, count, eq, gte, ilike, lte, or, sql, type SQL } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { POST_STATUSES } from '#/db/enums.ts';
import { postTypes, posts } from '#/db/schema/posts.ts';
import { translations } from '#/db/schema/translations.ts';
import { Id, Ids, Language, Paging } from '../inputs.ts';
import { columnsOf } from '../outputs.ts';
import { live, isTrashed } from '../trash/live.ts';

// The search column is Postgres's own working, and `retiredReactions` a retired column: never read
// back or sent out.
const { searchVector: _searchVector, retiredReactions: _retired, ...columns } = columnsOf(posts);

/** The posts in use, out of the Trash. */
export const notTrashed = live(posts);

/** The posts in the Trash. */
export const inTrash = isTrashed(posts);

export const postColumns = columns;

const {
  content: _content,
  customFieldsData: _customFieldsData,
  images: _images,
  documents: _documents,
  attachments: _attachments,
  pdfAttachment: _pdfAttachment,
  ...summary
} = columns;

/** A post without its body and the other fields that grow with it, for lists that leave them out. */
export const postSummaryColumns = summary;

export const Post = createSelectSchema(posts).omit({
  orgId: true,
  searchVector: true,
  retiredReactions: true,
});

export type Post = z.infer<typeof Post>;

const SORTABLE = [
  'createdAt',
  'updatedAt',
  'publishedAt',
  'scheduledAt',
  'title',
  'number',
  'viewCount',
  'featuredAt',
] as const;

const DATE_FIELDS = ['createdAt', 'updatedAt', 'publishedAt', 'scheduledAt'] as const;

/** The filters every post list takes, from members and from websites. */
export const PostFilter = Paging.extend({
  websiteId: Id,
  language: Language.optional(),
  search: z.string().trim().max(200).optional(),
  status: z.enum(POST_STATUSES).optional(),
  /** `post`, or the code of one of the website's post types. */
  type: z.string().trim().max(100).optional(),
  authorId: Id.optional(),
  featured: z.boolean().optional(),
  categoryIds: Ids.optional(),
  tagIds: Ids.optional(),
  dateField: z.enum(DATE_FIELDS).optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  sortField: z.enum(SORTABLE).default('createdAt'),
  sortDirection: z.enum(['asc', 'desc']).default('desc'),
});

export type PostFilter = z.infer<typeof PostFilter>;

/** The value stored in `posts.type` for a type code: `post`, or the website's post type id. */
export const typeIdOf = async (tx: Tx, websiteId: string, code: string) => {
  if (code === 'post') return 'post';

  const [type] = await tx
    .select({ id: postTypes.id })
    .from(postTypes)
    .where(and(eq(postTypes.websiteId, websiteId), eq(postTypes.code, code)));

  if (!type)
    throw new ORPCError('BAD_REQUEST', { message: `This website has no post type ${code}` });

  return type.id;
};

/** Scripts written without spaces between words: Postgres can't split them into words. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** At most this many words of a search count; the rest are ignored. */
const MAX_WORDS = 10;

/**
 * A search as a word query: every word, or the start of one, must appear (`монгол` finds
 * `Монголын`). Only letters and digits reach the query, so its syntax can't be injected. Empty
 * when the search has no letters or digits.
 */
export const wordQuery = (search: string) =>
  (search.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .slice(0, MAX_WORDS)
    .map((word) => `${word}:*`)
    .join(' & ');

/**
 * Matches the post's words (title, slug, excerpt and content) through its search index, and the
 * text in `language` when the website keeps it as a translation. Chinese and Japanese searches
 * match anywhere in the text instead, since their words aren't spaced. Callers pass `language`
 * only for another language than the website's default: the default is the post itself.
 */
const searchCondition = (search: string, language?: string) => {
  const pattern = `%${escapeLike(search)}%`;

  let inBase: SQL | undefined;

  if (UNSPACED.test(search)) {
    inBase = or(
      ilike(posts.title, pattern),
      ilike(posts.slug, pattern),
      ilike(posts.content, pattern),
      ilike(posts.excerpt, pattern),
    );
  } else {
    const words = wordQuery(search);

    // Nothing to look for, such as a search of only punctuation: no post matches.
    inBase = words ? sql`${posts.searchVector} @@ to_tsquery('simple', ${words})` : sql`false`;
  }

  if (!language) return inBase;

  return or(
    inBase,
    sql`exists (select 1 from ${translations} t where t.object_type = 'post' and t.object_id = ${posts.id}
      and t.language = ${language}
      and (t.title ilike ${pattern} or t.content ilike ${pattern} or t.excerpt ilike ${pattern}))`,
  );
};

const conditions = async (tx: Tx, filter: PostFilter, extra: (SQL | undefined)[]) => {
  const dateColumn = filter.dateField ? posts[filter.dateField] : undefined;

  return and(
    eq(posts.websiteId, filter.websiteId),
    filter.search ? searchCondition(filter.search, filter.language) : undefined,
    filter.status ? eq(posts.status, filter.status) : undefined,
    filter.type ? eq(posts.type, await typeIdOf(tx, filter.websiteId, filter.type)) : undefined,
    filter.authorId ? eq(posts.authorId, filter.authorId) : undefined,
    filter.featured === undefined ? undefined : eq(posts.featured, filter.featured),
    filter.categoryIds?.length
      ? sql`${posts.categoryIds} && ${sql.param(filter.categoryIds)}::text[]`
      : undefined,
    filter.tagIds?.length ? sql`${posts.tagIds} && ${sql.param(filter.tagIds)}::text[]` : undefined,
    dateColumn && filter.dateFrom ? gte(dateColumn, filter.dateFrom) : undefined,
    dateColumn && filter.dateTo ? lte(dateColumn, filter.dateTo) : undefined,
    ...extra,
  );
};

interface ListOptions {
  pinned?: string[];
  trashed?: boolean;
}

/**
 * One page of posts and the total, of the posts in use or, with `trashed`, of the Trash.
 * `pinned` posts lead the list in their order, and the rest follow in the filter's. Posts without
 * the sort's date, such as those never featured for `featuredAt`, come last either way.
 */
const listing = async (
  tx: Tx,
  filter: PostFilter,
  extra: (SQL | undefined)[],
  { pinned = [], trashed = false }: ListOptions,
) => {
  const where = await conditions(tx, filter, [trashed ? inTrash : notTrashed, ...extra]);
  const direction = filter.sortDirection === 'asc' ? sql`asc` : sql`desc`;
  const sortColumn = posts[filter.sortField];

  // As the indexes read: descending with nulls last, or that order backwards. Postgres matches an
  // index only on the same nulls order, even for a column that is never null.
  const indexed = (column: AnyColumn) =>
    filter.sortDirection === 'asc'
      ? sql`${column} asc nulls first`
      : sql`${column} desc nulls last`;

  // Posts without the sort's date (drafts, by publish date) go last, newest created first.
  const ordered = sortColumn.notNull
    ? [indexed(sortColumn)]
    : [sql`${sortColumn} ${direction} nulls last`, indexed(posts.createdAt)];

  const pinnedFirst = pinned.length
    ? [sql`array_position(${sql.param(pinned)}::text[], ${posts.id}) asc nulls last`]
    : [];

  return {
    where,
    orderBy: [...pinnedFirst, ...ordered, indexed(posts.id)],
    limit: filter.perPage,
    offset: (filter.page - 1) * filter.perPage,
    total: async () => {
      const [total] = await tx.select({ value: count() }).from(posts).where(where);

      return total?.value ?? 0;
    },
  };
};

export const findPosts = async (
  tx: Tx,
  filter: PostFilter,
  extra: (SQL | undefined)[] = [],
  options: ListOptions = {},
) => {
  const page = await listing(tx, filter, extra, options);

  const [rows, totalCount] = await Promise.all([
    tx
      .select(columns)
      .from(posts)
      .where(page.where)
      .orderBy(...page.orderBy)
      .limit(page.limit)
      .offset(page.offset),
    page.total(),
  ]);

  return { posts: rows, totalCount };
};

/** `findPosts` without the heavy columns: the database never reads a body for it. */
export const findPostSummaries = async (
  tx: Tx,
  filter: PostFilter,
  extra: (SQL | undefined)[] = [],
  options: ListOptions = {},
) => {
  const page = await listing(tx, filter, extra, options);

  const [rows, totalCount] = await Promise.all([
    tx
      .select(postSummaryColumns)
      .from(posts)
      .where(page.where)
      .orderBy(...page.orderBy)
      .limit(page.limit)
      .offset(page.offset),
    page.total(),
  ]);

  return { posts: rows, totalCount };
};
