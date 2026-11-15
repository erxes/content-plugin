import { ORPCError } from '@orpc/server';
import { and, asc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { kbArticles, kbCategories, kbTopics } from '#/db/schema/kb.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite, readingLanguage, workingLanguage } from '../access.ts';
import { Attachment, escapeLike, Id, Ids, Language, Name, SlugInput } from '../inputs.ts';
import { InLanguage, Removed, Translated } from '../outputs.ts';
import { createSlug, freeSlug } from '../slugs.ts';
import {
  inLanguage,
  inLanguageOne,
  removeTranslations,
  saveTranslations,
  splitChange,
  TranslationInput,
  translationsOf,
  upsertTranslation,
} from '../translations/fields.ts';
import { KbTopic, openTopic, topicColumns } from './rows.ts';

const TopicFields = z.object({
  title: Name.optional(),
  slug: SlugInput.optional(),
  description: z.string().max(10_000).optional(),
  color: z.string().trim().max(50).optional(),
  backgroundImage: Attachment.nullable().optional(),
  translations: z.array(TranslationInput).max(50).optional(),
});

const Counts = { categoryCount: z.number(), articleCount: z.number() };

/** The website's topics in order, each with how many categories and articles it holds. */
const list = reads(PERMISSIONS.kbView)
  .input(
    z.object({
      websiteId: Id,
      language: Language.optional(),
      search: z.string().trim().max(200).optional(),
    }),
  )
  .output(z.array(KbTopic.extend({ ...Counts, ...Translated })))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const language = readingLanguage(member, website, input.language);
    const pattern = input.search ? `%${escapeLike(input.search)}%` : undefined;
    const rows = await tx
      .select({
        ...topicColumns,
        categoryCount: sql<number>`(select count(*) from ${kbCategories} where ${eq(kbCategories.topicId, kbTopics.id)})::int`,
        articleCount: sql<number>`(select count(*) from ${kbArticles} where ${eq(kbArticles.topicId, kbTopics.id)})::int`,
      })
      .from(kbTopics)
      .where(
        and(
          eq(kbTopics.websiteId, website.id),
          pattern
            ? or(ilike(kbTopics.title, pattern), ilike(kbTopics.description, pattern))
            : undefined,
        ),
      )
      .orderBy(asc(kbTopics.order), asc(kbTopics.createdAt));

    return inLanguage(tx, 'kb_topic', rows, language, website.language);
  });

const get = reads(PERMISSIONS.kbView)
  .input(z.object({ id: Id, language: Language.optional() }))
  .output(z.object({ topic: KbTopic.extend(Translated), ...InLanguage }))
  .handler(async ({ input, context: { tx, member } }) => {
    const { topic: found, website } = await openTopic(tx, member, input.id);
    const language = readingLanguage(member, website, input.language);

    return {
      topic: await inLanguageOne(tx, 'kb_topic', found, language, website.language),
      language,
      translations: await translationsOf(tx, 'kb_topic', found.id),
    };
  });

/** A new topic goes last; its slug is the first free one from the slug or title. */
const create = writes(PERMISSIONS.kbManage)
  .input(TopicFields.extend({ websiteId: Id, title: Name }))
  .output(KbTopic)
  .handler(async ({ input: { websiteId, translations, ...fields }, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, websiteId, { lock: true });
    const slug = await freeSlug(tx, kbTopics, website.id, createSlug(fields.slug || fields.title));
    const [last] = await tx
      .select({ value: sql<number>`coalesce(max(${kbTopics.order}), -1)::int` })
      .from(kbTopics)
      .where(eq(kbTopics.websiteId, website.id));
    const [topic] = await tx
      .insert(kbTopics)
      .values({
        ...fields,
        slug,
        order: (last?.value ?? -1) + 1,
        orgId: member.orgId,
        websiteId: website.id,
        createdBy: member.userId,
      })
      .returning(topicColumns);

    if (!topic) throw new ORPCError('INTERNAL_SERVER_ERROR');

    await saveTranslations(
      tx,
      { orgId: member.orgId, websiteId: website.id, objectType: 'kb_topic', objectId: topic.id },
      translations ?? [],
      website.language,
    );

    return topic;
  });

/** A change in another language goes to that language's translation. */
const update = writes(PERMISSIONS.kbManage)
  .input(TopicFields.extend({ id: Id, language: Language.optional() }))
  .output(KbTopic)
  .handler(
    async ({
      input: { id, language: asked, translations, ...fields },
      context: { tx, member },
    }) => {
      const { website } = await openTopic(tx, member, id, true);
      const language = workingLanguage(member, website, asked);
      const target = {
        orgId: member.orgId,
        websiteId: website.id,
        objectType: 'kb_topic' as const,
        objectId: id,
      };
      const { base, translated } = splitChange('kb_topic', fields, language, website.language);

      if (translated) await upsertTranslation(tx, target, { language, ...translated });

      const slugFrom = base.slug || base.title;
      const slug = slugFrom
        ? await freeSlug(tx, kbTopics, website.id, createSlug(slugFrom), id)
        : undefined;
      const [topic] = await tx
        .update(kbTopics)
        .set({ ...base, ...(slug ? { slug } : {}), updatedAt: new Date() })
        .where(eq(kbTopics.id, id))
        .returning(topicColumns);

      if (!topic) throw new ORPCError('NOT_FOUND', { message: 'No such topic' });

      await saveTranslations(
        tx,
        target,
        (translations ?? []).filter((t) => t.language !== language),
        website.language,
      );

      return topic;
    },
  );

/** Deletes the topic with its categories and articles, and their translations. */
const remove = writes(PERMISSIONS.kbManage)
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    await openTopic(tx, member, input.id);

    const categoryIds = await tx
      .select({ id: kbCategories.id })
      .from(kbCategories)
      .where(eq(kbCategories.topicId, input.id));
    const articleIds = await tx
      .select({ id: kbArticles.id })
      .from(kbArticles)
      .where(eq(kbArticles.topicId, input.id));

    await removeTranslations(
      tx,
      'kb_category',
      categoryIds.map((row) => row.id),
    );
    await removeTranslations(
      tx,
      'kb_article',
      articleIds.map((row) => row.id),
    );
    await removeTranslations(tx, 'kb_topic', [input.id]);
    await tx.delete(kbTopics).where(eq(kbTopics.id, input.id));

    return { id: input.id };
  });

/** Numbers the given topics 0, 1, 2… in the order given. */
const reorder = writes(PERMISSIONS.kbManage)
  .input(z.object({ websiteId: Id, ids: Ids.min(1) }))
  .output(z.object({ ids: z.array(z.string()) }))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId, { lock: true });
    const found = await tx
      .select({ id: kbTopics.id })
      .from(kbTopics)
      .where(and(eq(kbTopics.websiteId, website.id), inArray(kbTopics.id, input.ids)));

    if (found.length !== new Set(input.ids).size) {
      throw new ORPCError('BAD_REQUEST', { message: 'A topic is not on this website' });
    }

    for (const [order, id] of input.ids.entries()) {
      await tx.update(kbTopics).set({ order }).where(eq(kbTopics.id, id));
    }

    return { ids: input.ids };
  });

export const kbTopicProcedures = { list, get, create, update, remove, reorder };
