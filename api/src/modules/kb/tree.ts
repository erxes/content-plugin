import { ORPCError } from '@orpc/server';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import { kbArticles, kbCategories } from '#/db/schema/kb.ts';
import { categoryInTopic } from './rows.ts';

/** The category and every category under it. */
export const subtreeOf = async (tx: Tx, categoryId: string) => {
  const { rows } = await tx.execute<{ id: string }>(sql`
    with recursive down as (
      select id from ${kbCategories} where id = ${categoryId}
      union all
      select c.id from ${kbCategories} c join down on c.parent_id = down.id
    )
    select id from down`);

  return rows.map((row) => row.id);
};

/** The parent must be in the topic and must not be the category or one under it. */
export const checkParent = async (tx: Tx, topicId: string, parentId: string, selfId?: string) => {
  await categoryInTopic(tx, topicId, parentId);

  if (selfId && (await subtreeOf(tx, selfId)).includes(parentId)) {
    throw new ORPCError('BAD_REQUEST', { message: 'A category cannot sit under itself' });
  }
};

/** Moves the category, the categories under it and all their articles to another topic. */
export const moveToTopic = async (tx: Tx, categoryId: string, topicId: string) => {
  const ids = await subtreeOf(tx, categoryId);

  await tx.update(kbCategories).set({ topicId }).where(inArray(kbCategories.id, ids));
  await tx.update(kbArticles).set({ topicId }).where(inArray(kbArticles.categoryId, ids));
};

/** The next `order` among the category's siblings. */
export const nextOrder = async (tx: Tx, topicId: string, parentId: string | null | undefined) => {
  const [last] = await tx
    .select({ value: sql<number>`coalesce(max(${kbCategories.order}), -1)::int` })
    .from(kbCategories)
    .where(
      and(
        eq(kbCategories.topicId, topicId),
        parentId ? eq(kbCategories.parentId, parentId) : isNull(kbCategories.parentId),
      ),
    );

  return (last?.value ?? -1) + 1;
};
