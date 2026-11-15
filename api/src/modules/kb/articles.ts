import { ORPCError } from '@orpc/server';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { POST_STATUSES } from '#/db/enums.ts';
import { kbArticles } from '#/db/schema/kb.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite, readingLanguage, workingLanguage } from '../access.ts';
import { Id, Ids, Language, Name } from '../inputs.ts';
import { InLanguage, Translated } from '../outputs.ts';
import { createSlug, freeSlug } from '../slugs.ts';
import {
  inLanguage,
  inLanguageOne,
  removeTranslations,
  saveTranslations,
  splitChange,
  translationsOf,
  upsertTranslation,
} from '../translations/fields.ts';
import { ArticleFilter, findArticles } from './article-query.ts';
import {
  ArticleFields,
  categoryOnWebsite,
  createArticle,
  setStatuses,
  statusChange,
} from './article-service.ts';
import { articleColumns, KbArticle, openArticle, settleArticles } from './rows.ts';

const StatusCounts = z.record(z.enum(POST_STATUSES), z.number());

const list = reads(PERMISSIONS.kbView)
  .input(ArticleFilter)
  .output(
    z.object({
      articles: z.array(KbArticle.extend(Translated)),
      totalCount: z.number(),
      statusCounts: StatusCounts,
      language: z.string(),
    }),
  )
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const language = readingLanguage(member, website, input.language);
    const found = await findArticles(tx, { ...input, language });

    return {
      ...found,
      articles: await inLanguage(tx, 'kb_article', found.articles, language, website.language),
      language,
    };
  });

const get = reads(PERMISSIONS.kbView)
  .input(z.object({ id: Id, language: Language.optional() }))
  .output(z.object({ article: KbArticle.extend(Translated), ...InLanguage }))
  .handler(async ({ input, context: { tx, member } }) => {
    const { website } = await openArticle(tx, member, input.id);

    await settleArticles(tx, website.id);

    const { article: found } = await openArticle(tx, member, input.id);
    const language = readingLanguage(member, website, input.language);

    return {
      article: await inLanguageOne(tx, 'kb_article', found, language, website.language),
      language,
      translations: await translationsOf(tx, 'kb_article', found.id),
    };
  });

const create = writes(PERMISSIONS.kbManage)
  .input(ArticleFields.extend({ websiteId: Id, title: Name, categoryId: Id }))
  .output(KbArticle)
  .handler(async ({ input: { websiteId, ...fields }, context: { tx, member } }) =>
    createArticle(tx, member, await openWebsite(tx, member, websiteId, { lock: true }), fields),
  );

/**
 * A change in another language goes to that language's translation. A new
 * category may be in another topic of the website; the article moves with it.
 */
const update = writes(PERMISSIONS.kbManage)
  .input(ArticleFields.extend({ id: Id, language: Language.optional() }))
  .output(KbArticle)
  .handler(
    async ({
      input: { id, language: asked, translations, ...fields },
      context: { tx, member },
    }) => {
      const { article: existing, website } = await openArticle(tx, member, id, true);
      const language = workingLanguage(member, website, asked);
      const target = {
        orgId: member.orgId,
        websiteId: website.id,
        objectType: 'kb_article' as const,
        objectId: id,
      };
      const { base, translated } = splitChange('kb_article', fields, language, website.language);
      const category = base.categoryId
        ? await categoryOnWebsite(tx, website.id, base.categoryId)
        : undefined;
      const status = base.status ?? existing.status;
      const scheduledAt = base.scheduledAt === undefined ? existing.scheduledAt : base.scheduledAt;
      const stamps =
        base.status && base.status !== existing.status
          ? statusChange(member, status, scheduledAt, existing)
          : {};

      if (translated) await upsertTranslation(tx, target, { language, ...translated });

      const slugFrom = base.slug || base.title;
      const slug = slugFrom
        ? await freeSlug(tx, kbArticles, website.id, createSlug(slugFrom), id)
        : undefined;
      const [article] = await tx
        .update(kbArticles)
        .set({
          ...base,
          ...stamps,
          ...(category ? { topicId: category.topicId } : {}),
          ...(slug ? { slug } : {}),
          updatedBy: member.userId,
          updatedAt: new Date(),
        })
        .where(eq(kbArticles.id, id))
        .returning(articleColumns);

      if (!article) throw new ORPCError('NOT_FOUND', { message: 'No such article' });

      await saveTranslations(
        tx,
        target,
        (translations ?? []).filter((t) => t.language !== language),
        website.language,
      );

      return article;
    },
  );

const Bulk = z.object({ websiteId: Id, ids: Ids.min(1) });

/** Sets the status of several articles; `scheduled` needs a future `scheduledAt`. */
const setStatus = writes(PERMISSIONS.kbManage)
  .input(
    Bulk.extend({
      status: z.enum(POST_STATUSES),
      scheduledAt: z.coerce.date().nullable().optional(),
    }),
  )
  .output(z.object({ ids: z.array(z.string()) }))
  .handler(async ({ input: { websiteId, ...change }, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, websiteId);

    return { ids: await setStatuses(tx, member, website.id, change) };
  });

/** Deletes the website's articles among `ids`, with their translations. */
const remove = writes(PERMISSIONS.kbManage)
  .input(Bulk)
  .output(z.object({ ids: z.array(z.string()) }))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const removed = await tx
      .delete(kbArticles)
      .where(and(eq(kbArticles.websiteId, website.id), inArray(kbArticles.id, input.ids)))
      .returning({ id: kbArticles.id });
    const ids = removed.map((row) => row.id);

    await removeTranslations(tx, 'kb_article', ids);

    return { ids };
  });

export const kbArticleProcedures = { list, get, create, update, setStatus, remove };
