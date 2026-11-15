import { ORPCError } from '@orpc/server';
import { and, asc, eq, or, sql } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { REACTIONS, type Reaction } from '#/db/enums.ts';
import { kbArticles, kbCategories, kbTopics } from '#/db/schema/kb.ts';
import type { Website } from '../access.ts';
import { Language } from '../inputs.ts';
import { Translated } from '../outputs.ts';
import { ArticleFilter, findArticles } from '../kb/article-query.ts';
import {
  articleColumns,
  categoryColumns,
  KbArticle,
  KbCategory,
  KbTopic,
  settleArticles,
  topicColumns,
} from '../kb/rows.ts';
import { inLanguage, inLanguageOne } from '../translations/fields.ts';
import { siteLanguage } from './posts.ts';
import { siteReads } from './site.ts';

const Key = z.string().min(1).max(500);

/** What a visitor may read: published, and private only for a signed-in customer. */
const visible = (signedIn: boolean) =>
  and(eq(kbArticles.status, 'published'), signedIn ? undefined : eq(kbArticles.isPrivate, false));

const byKey = (table: { id: PgColumn; slug: PgColumn }, key: string) =>
  or(eq(table.id, key), eq(table.slug, key));

const topics = siteReads
  .route({ method: 'GET', path: '/kb/topics', summary: 'Knowledge base topics' })
  .input(z.object({ language: Language.optional() }))
  .output(z.array(KbTopic.extend(Translated)))
  .handler(async ({ input, context: { tx, website } }) => {
    const language = siteLanguage(website, input.language);
    const rows = await tx
      .select(topicColumns)
      .from(kbTopics)
      .where(eq(kbTopics.websiteId, website.id))
      .orderBy(asc(kbTopics.order), asc(kbTopics.createdAt));

    return inLanguage(tx, 'kb_topic', rows, language, website.language);
  });

/** A topic by id or slug, with its categories as flat rows and the articles a visitor may read. */
const topic = siteReads
  .route({ method: 'GET', path: '/kb/topics/{key}', summary: 'One topic and its categories' })
  .input(z.object({ key: Key, language: Language.optional() }))
  .output(
    KbTopic.extend({
      ...Translated,
      categories: z.array(KbCategory.extend({ articleCount: z.number(), ...Translated })),
    }),
  )
  .handler(async ({ input, context: { tx, website, customer } }) => {
    const language = siteLanguage(website, input.language);

    await settleArticles(tx, website.id);

    const [found] = await tx
      .select(topicColumns)
      .from(kbTopics)
      .where(and(eq(kbTopics.websiteId, website.id), byKey(kbTopics, input.key)));

    if (!found) throw new ORPCError('NOT_FOUND', { message: 'No such topic' });

    const categories = await tx
      .select({
        ...categoryColumns,
        articleCount: sql<number>`(select count(*) from ${kbArticles} where ${and(
          eq(kbArticles.categoryId, kbCategories.id),
          visible(Boolean(customer)),
        )})::int`,
      })
      .from(kbCategories)
      .where(eq(kbCategories.topicId, found.id))
      .orderBy(asc(kbCategories.order), asc(kbCategories.createdAt));

    return {
      ...(await inLanguageOne(tx, 'kb_topic', found, language, website.language)),
      categories: await inLanguage(tx, 'kb_category', categories, language, website.language),
    };
  });

const articles = siteReads
  .route({ method: 'GET', path: '/kb/articles', summary: 'Published articles' })
  .input(
    ArticleFilter.pick({
      topicId: true,
      categoryId: true,
      search: true,
      language: true,
      sortField: true,
      sortDirection: true,
    }).extend({
      page: z.coerce.number().int().min(1).default(1),
      perPage: z.coerce.number().int().min(1).max(100).default(20),
    }),
  )
  .output(
    z.object({
      articles: z.array(KbArticle.extend(Translated)),
      totalCount: z.number(),
      language: z.string(),
    }),
  )
  .handler(async ({ input, context: { tx, website, customer } }) => {
    const language = siteLanguage(website, input.language);
    const found = await findArticles(tx, { ...input, websiteId: website.id, language }, [
      visible(Boolean(customer)),
    ]);

    return {
      articles: await inLanguage(tx, 'kb_article', found.articles, language, website.language),
      totalCount: found.totalCount,
      language,
    };
  });

const findVisible = async (tx: Tx, website: Website, key: string, signedIn: boolean) => {
  await settleArticles(tx, website.id);

  const [article] = await tx
    .select(articleColumns)
    .from(kbArticles)
    .where(and(eq(kbArticles.websiteId, website.id), byKey(kbArticles, key), visible(signedIn)));

  if (!article) throw new ORPCError('NOT_FOUND', { message: 'No such article' });

  return article;
};

/** An article by id or slug. Each read counts as a view. */
const article = siteReads
  .route({ method: 'GET', path: '/kb/articles/{key}', summary: 'One article; counts a view' })
  .input(z.object({ key: Key, language: Language.optional() }))
  .output(KbArticle.extend(Translated))
  .handler(async ({ input, context: { tx, website, customer } }) => {
    const language = siteLanguage(website, input.language);
    const found = await findVisible(tx, website, input.key, Boolean(customer));
    const [counted = found] = await tx
      .update(kbArticles)
      .set({ viewCount: sql`${kbArticles.viewCount} + 1` })
      .where(eq(kbArticles.id, found.id))
      .returning(articleColumns);

    return inLanguageOne(tx, 'kb_article', counted, language, website.language);
  });

const countOf = (reaction: Reaction) =>
  sql`coalesce((${kbArticles.reactionCounts} ->> ${reaction})::int, 0)`;

/** Only the reactions the article turned on; a count never goes below zero. */
const reaction = siteReads
  .route({ method: 'POST', path: '/kb/articles/{id}/reactions', summary: 'React to an article' })
  .input(
    z.object({
      id: z.string().min(1).max(100),
      reaction: z.enum(REACTIONS),
      action: z.enum(['add', 'remove']).default('add'),
    }),
  )
  .output(KbArticle.pick({ id: true, reactionCounts: true }))
  .handler(async ({ input, context: { tx, website, customer } }) => {
    const found = await findVisible(tx, website, input.id, Boolean(customer));

    if (!found.reactions.includes(input.reaction)) {
      throw new ORPCError('BAD_REQUEST', { message: 'This article does not take that reaction' });
    }

    const next =
      input.action === 'add'
        ? sql`${countOf(input.reaction)} + 1`
        : sql`greatest(${countOf(input.reaction)} - 1, 0)`;
    const [updated] = await tx
      .update(kbArticles)
      .set({
        reactionCounts: sql`jsonb_strip_nulls(${kbArticles.reactionCounts} || jsonb_build_object(${input.reaction}::text, nullif(${next}, 0)))`,
      })
      .where(eq(kbArticles.id, found.id))
      .returning({ id: kbArticles.id, reactionCounts: kbArticles.reactionCounts });

    if (!updated) throw new ORPCError('NOT_FOUND', { message: 'No such article' });

    return updated;
  });

export const publicKb = {
  kbTopics: topics,
  kbTopic: topic,
  kbArticles: articles,
  kbArticle: article,
  kbReaction: reaction,
};
