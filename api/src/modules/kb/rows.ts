import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, eq, lte } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import type { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { kbArticles, kbCategories, kbTopics } from '#/db/schema/kb.ts';
import { openWebsite } from '../access.ts';
import { columnsOf } from '../outputs.ts';

/** Row schemas and selected columns, without `org_id`. */
export const topicColumns = columnsOf(kbTopics);
export const categoryColumns = columnsOf(kbCategories);
export const articleColumns = columnsOf(kbArticles);

export const KbTopic = createSelectSchema(kbTopics).omit({ orgId: true });
export const KbCategory = createSelectSchema(kbCategories).omit({ orgId: true });
export const KbArticle = createSelectSchema(kbArticles).omit({ orgId: true });
export type KbArticle = z.infer<typeof KbArticle>;

const notFound = (what: string) => new ORPCError('NOT_FOUND', { message: `No such ${what}` });

/** A topic and its website, opened for the member; `lock` takes the website row. */
export const openTopic = async (tx: Tx, member: PluginMember, id: string, lock = false) => {
  const [topic] = await tx.select(topicColumns).from(kbTopics).where(eq(kbTopics.id, id));

  if (!topic) throw notFound('topic');

  return { topic, website: await openWebsite(tx, member, topic.websiteId, { lock }) };
};

export const openCategory = async (tx: Tx, member: PluginMember, id: string, lock = false) => {
  const [category] = await tx
    .select(categoryColumns)
    .from(kbCategories)
    .where(eq(kbCategories.id, id));

  if (!category) throw notFound('category');

  return { category, website: await openWebsite(tx, member, category.websiteId, { lock }) };
};

export const openArticle = async (tx: Tx, member: PluginMember, id: string, lock = false) => {
  const [article] = await tx.select(articleColumns).from(kbArticles).where(eq(kbArticles.id, id));

  if (!article) throw notFound('article');

  return { article, website: await openWebsite(tx, member, article.websiteId, { lock }) };
};

/** A category of the topic, or BAD_REQUEST. */
export const categoryInTopic = async (tx: Tx, topicId: string, categoryId: string) => {
  const [category] = await tx
    .select(categoryColumns)
    .from(kbCategories)
    .where(and(eq(kbCategories.id, categoryId), eq(kbCategories.topicId, topicId)));

  if (!category) {
    throw new ORPCError('BAD_REQUEST', { message: 'The category is not in this topic' });
  }

  return category;
};

/**
 * Publishes the website's scheduled articles whose time has come. Lists and
 * lookups call it first, so an article goes live on time without a worker.
 */
export const settleArticles = (tx: Tx, websiteId: string) =>
  tx
    .update(kbArticles)
    .set({ status: 'published', publishedAt: kbArticles.scheduledAt })
    .where(
      and(
        eq(kbArticles.websiteId, websiteId),
        eq(kbArticles.status, 'scheduled'),
        lte(kbArticles.scheduledAt, new Date()),
      ),
    );
