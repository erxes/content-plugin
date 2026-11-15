import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { POST_STATUSES, type PostStatus } from '#/db/enums.ts';
import { kbArticles } from '#/db/schema/kb.ts';
import { translations } from '#/db/schema/translations.ts';
import { escapeLike, Id, Language, Paging } from '../inputs.ts';
import { articleColumns, settleArticles } from './rows.ts';
import { subtreeOf } from './tree.ts';

const SORTABLE = ['updatedAt', 'createdAt', 'publishedAt', 'title', 'viewCount'] as const;

/** What article lists filter by, for members and for websites. */
export const ArticleFilter = Paging.extend({
  websiteId: Id,
  topicId: Id.optional(),
  /** The category and every category under it. */
  categoryId: Id.optional(),
  status: z.enum(POST_STATUSES).optional(),
  search: z.string().trim().max(200).optional(),
  createdBy: Id.optional(),
  isPrivate: z.boolean().optional(),
  language: Language.optional(),
  sortField: z.enum(SORTABLE).default('updatedAt'),
  sortDirection: z.enum(['asc', 'desc']).default('desc'),
});
export type ArticleFilter = z.infer<typeof ArticleFilter>;

/** Matches the base text, and the text in `language` when that is a translation. */
const searchCondition = (search: string, language?: string) => {
  const pattern = `%${escapeLike(search)}%`;
  const inBase = or(
    ilike(kbArticles.title, pattern),
    ilike(kbArticles.summary, pattern),
    ilike(kbArticles.content, pattern),
  );

  if (!language) return inBase;

  return or(
    inBase,
    sql`exists (select 1 from ${translations} t where t.object_type = 'kb_article'
      and t.object_id = ${kbArticles.id} and t.language = ${language}
      and (t.title ilike ${pattern} or t.content ilike ${pattern} or t.excerpt ilike ${pattern}))`,
  );
};

/** Every condition but the status, which the status counts leave out. */
const conditions = async (tx: Tx, filter: ArticleFilter, extra: (SQL | undefined)[]) =>
  and(
    eq(kbArticles.websiteId, filter.websiteId),
    filter.topicId ? eq(kbArticles.topicId, filter.topicId) : undefined,
    filter.categoryId
      ? inArray(kbArticles.categoryId, await subtreeOf(tx, filter.categoryId))
      : undefined,
    filter.search ? searchCondition(filter.search, filter.language) : undefined,
    filter.createdBy ? eq(kbArticles.createdBy, filter.createdBy) : undefined,
    filter.isPrivate === undefined ? undefined : eq(kbArticles.isPrivate, filter.isPrivate),
    ...extra,
  );

/** One page of articles, the total, and how many of each status the other filters match. */
export const findArticles = async (
  tx: Tx,
  filter: ArticleFilter,
  extra: (SQL | undefined)[] = [],
) => {
  await settleArticles(tx, filter.websiteId);

  const shared = await conditions(tx, filter, extra);
  const where = and(shared, filter.status ? eq(kbArticles.status, filter.status) : undefined);
  const order = filter.sortDirection === 'asc' ? asc : desc;
  const [rows, [total], byStatus] = await Promise.all([
    tx
      .select(articleColumns)
      .from(kbArticles)
      .where(where)
      .orderBy(order(kbArticles[filter.sortField]), order(kbArticles.id))
      .limit(filter.perPage)
      .offset((filter.page - 1) * filter.perPage),
    tx.select({ value: count() }).from(kbArticles).where(where),
    tx
      .select({ status: kbArticles.status, value: count() })
      .from(kbArticles)
      .where(shared)
      .groupBy(kbArticles.status),
  ]);
  const statusCounts: Record<PostStatus, number> = {
    draft: 0,
    published: 0,
    scheduled: 0,
    archived: 0,
  };

  for (const row of byStatus) statusCounts[row.status] = row.value;

  return { articles: rows, totalCount: total?.value ?? 0, statusCounts };
};
