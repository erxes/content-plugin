import { escapeLike } from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  isNotNull,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { POST_STATUSES } from '#/db/enums.ts';
import { postTypes, posts } from '#/db/schema/posts.ts';
import { translations } from '#/db/schema/translations.ts';
import { Id, Ids, Language, Paging } from '../inputs.ts';
import { columnsOf } from '../outputs.ts';
import { publishStatuses } from './activity.ts';

const columns = columnsOf(posts);

export const postColumns = columns;
export const Post = createSelectSchema(posts).omit({ orgId: true });
export type Post = z.infer<typeof Post>;

const SORTABLE = [
  'createdAt',
  'updatedAt',
  'publishedAt',
  'scheduledAt',
  'title',
  'number',
  'viewCount',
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

/**
 * Publishes the website's scheduled posts whose time has come and archives
 * published posts past their archive time. Lists and lookups call it first,
 * so a post goes live on time without a background job.
 */
export const settleSchedule = async (tx: Tx, websiteId: string) => {
  const now = new Date();
  const published = await tx
    .update(posts)
    .set({
      status: 'published',
      publishedAt: sql`coalesce(${posts.publishedAt}, ${posts.scheduledAt})`,
    })
    .where(
      and(
        eq(posts.websiteId, websiteId),
        eq(posts.status, 'scheduled'),
        lte(posts.scheduledAt, now),
      ),
    )
    .returning(columns);
  const archived = await tx
    .update(posts)
    .set({ status: 'archived' })
    .where(
      and(
        eq(posts.websiteId, websiteId),
        eq(posts.status, 'published'),
        isNotNull(posts.archiveAt),
        lte(posts.archiveAt, now),
      ),
    )
    .returning(columns);

  // The schedule moved them: no member did.
  await publishStatuses(tx, null, [
    ...published.map((post) => ({ before: 'scheduled' as const, post })),
    ...archived.map((post) => ({ before: 'published' as const, post })),
  ]);
};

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

/** Matches the base text, and the text in `language` when the website keeps it as a translation. */
const searchCondition = (search: string, language?: string) => {
  const pattern = `%${escapeLike(search)}%`;
  const inBase = or(
    ilike(posts.title, pattern),
    ilike(posts.slug, pattern),
    ilike(posts.content, pattern),
    ilike(posts.excerpt, pattern),
  );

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

/** One page of posts and the total, after the schedule is settled. */
export const findPosts = async (tx: Tx, filter: PostFilter, extra: (SQL | undefined)[] = []) => {
  await settleSchedule(tx, filter.websiteId);

  const where = await conditions(tx, filter, extra);
  const order = filter.sortDirection === 'asc' ? asc : desc;
  const [rows, [total]] = await Promise.all([
    tx
      .select(columns)
      .from(posts)
      .where(where)
      .orderBy(order(posts[filter.sortField]), order(posts.id))
      .limit(filter.perPage)
      .offset((filter.page - 1) * filter.perPage),
    tx.select({ value: count() }).from(posts).where(where),
  ]);

  return { posts: rows, totalCount: total?.value ?? 0 };
};
