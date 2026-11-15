import { ORPCError } from '@orpc/server';
import { and, asc, count, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { kbArticles, kbCategories } from '#/db/schema/kb.ts';
import { reads, writes } from '#/orpc.ts';
import { readingLanguage, workingLanguage } from '../access.ts';
import { Id, Ids, Language, Name, SlugInput } from '../inputs.ts';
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
import { categoryColumns, KbCategory, openCategory, openTopic } from './rows.ts';
import { checkParent, moveToTopic, nextOrder } from './tree.ts';

const CategoryFields = z.object({
  title: Name.optional(),
  slug: SlugInput.optional(),
  description: z.string().max(10_000).optional(),
  icon: z.string().trim().max(100).optional(),
  parentId: Id.nullable().optional(),
  translations: z.array(TranslationInput).max(50).optional(),
});

/** The topic's categories as flat rows in order, each with its own article count. */
const list = reads(PERMISSIONS.kbView)
  .input(z.object({ topicId: Id, language: Language.optional() }))
  .output(z.array(KbCategory.extend({ articleCount: z.number(), ...Translated })))
  .handler(async ({ input, context: { tx, member } }) => {
    const { website } = await openTopic(tx, member, input.topicId);
    const language = readingLanguage(member, website, input.language);
    const rows = await tx
      .select({
        ...categoryColumns,
        articleCount: sql<number>`(select count(*) from ${kbArticles} where ${eq(kbArticles.categoryId, kbCategories.id)})::int`,
      })
      .from(kbCategories)
      .where(eq(kbCategories.topicId, input.topicId))
      .orderBy(asc(kbCategories.order), asc(kbCategories.createdAt));

    return inLanguage(tx, 'kb_category', rows, language, website.language);
  });

const get = reads(PERMISSIONS.kbView)
  .input(z.object({ id: Id, language: Language.optional() }))
  .output(z.object({ category: KbCategory.extend(Translated), ...InLanguage }))
  .handler(async ({ input, context: { tx, member } }) => {
    const { category: found, website } = await openCategory(tx, member, input.id);
    const language = readingLanguage(member, website, input.language);

    return {
      category: await inLanguageOne(tx, 'kb_category', found, language, website.language),
      language,
      translations: await translationsOf(tx, 'kb_category', found.id),
    };
  });

/** A new category goes last among its siblings. */
const create = writes(PERMISSIONS.kbManage)
  .input(CategoryFields.extend({ topicId: Id, title: Name }))
  .output(KbCategory)
  .handler(async ({ input: { topicId, translations, ...fields }, context: { tx, member } }) => {
    const { website } = await openTopic(tx, member, topicId, true);

    if (fields.parentId) await checkParent(tx, topicId, fields.parentId);

    const slug = await freeSlug(
      tx,
      kbCategories,
      website.id,
      createSlug(fields.slug || fields.title),
    );
    const [category] = await tx
      .insert(kbCategories)
      .values({
        ...fields,
        slug,
        topicId,
        order: await nextOrder(tx, topicId, fields.parentId),
        orgId: member.orgId,
        websiteId: website.id,
        createdBy: member.userId,
      })
      .returning(categoryColumns);

    if (!category) throw new ORPCError('INTERNAL_SERVER_ERROR');

    await saveTranslations(
      tx,
      {
        orgId: member.orgId,
        websiteId: website.id,
        objectType: 'kb_category',
        objectId: category.id,
      },
      translations ?? [],
      website.language,
    );

    return category;
  });

/**
 * A change in another language goes to that language's translation. A new
 * `topicId` moves the category, everything under it and their articles there.
 */
const update = writes(PERMISSIONS.kbManage)
  .input(CategoryFields.extend({ id: Id, topicId: Id.optional(), language: Language.optional() }))
  .output(KbCategory)
  .handler(
    async ({
      input: { id, topicId, language: asked, translations, ...fields },
      context: { tx, member },
    }) => {
      const { category: existing, website } = await openCategory(tx, member, id, true);
      const language = workingLanguage(member, website, asked);
      const target = {
        orgId: member.orgId,
        websiteId: website.id,
        objectType: 'kb_category' as const,
        objectId: id,
      };
      const { base, translated } = splitChange('kb_category', fields, language, website.language);
      const moving = topicId !== undefined && topicId !== existing.topicId;

      if (moving) {
        const { website: other } = await openTopic(tx, member, topicId);

        if (other.id !== website.id) {
          throw new ORPCError('BAD_REQUEST', { message: 'The topic is not on this website' });
        }

        if (!base.parentId) base.parentId = null;

        await moveToTopic(tx, id, topicId);
      }

      if (base.parentId) await checkParent(tx, topicId ?? existing.topicId, base.parentId, id);

      if (translated) await upsertTranslation(tx, target, { language, ...translated });

      const slugFrom = base.slug || base.title;
      const slug = slugFrom
        ? await freeSlug(tx, kbCategories, website.id, createSlug(slugFrom), id)
        : undefined;
      const [category] = await tx
        .update(kbCategories)
        .set({ ...base, ...(slug ? { slug } : {}), updatedAt: new Date() })
        .where(eq(kbCategories.id, id))
        .returning(categoryColumns);

      if (!category) throw new ORPCError('NOT_FOUND', { message: 'No such category' });

      await saveTranslations(
        tx,
        target,
        (translations ?? []).filter((t) => t.language !== language),
        website.language,
      );

      return category;
    },
  );

/** Refused while articles or other categories are in it: move or delete those first. */
const remove = writes(PERMISSIONS.kbManage)
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    await openCategory(tx, member, input.id);

    const [articles] = await tx
      .select({ value: count() })
      .from(kbArticles)
      .where(eq(kbArticles.categoryId, input.id));
    const [children] = await tx
      .select({ value: count() })
      .from(kbCategories)
      .where(eq(kbCategories.parentId, input.id));

    if (articles?.value || children?.value) {
      throw new ORPCError('CONFLICT', {
        message: 'Move or delete its articles and categories first',
        data: { articleCount: articles?.value ?? 0, categoryCount: children?.value ?? 0 },
      });
    }

    await removeTranslations(tx, 'kb_category', [input.id]);
    await tx.delete(kbCategories).where(eq(kbCategories.id, input.id));

    return { id: input.id };
  });

/** Numbers the given siblings 0, 1, 2… in the order given; they must share the parent. */
const reorder = writes(PERMISSIONS.kbManage)
  .input(z.object({ topicId: Id, parentId: Id.nullable(), ids: Ids.min(1) }))
  .output(z.object({ ids: z.array(z.string()) }))
  .handler(async ({ input, context: { tx, member } }) => {
    await openTopic(tx, member, input.topicId, true);

    const found = await tx
      .select({ id: kbCategories.id })
      .from(kbCategories)
      .where(
        and(
          eq(kbCategories.topicId, input.topicId),
          input.parentId
            ? eq(kbCategories.parentId, input.parentId)
            : isNull(kbCategories.parentId),
          inArray(kbCategories.id, input.ids),
        ),
      );

    if (found.length !== new Set(input.ids).size) {
      throw new ORPCError('BAD_REQUEST', { message: 'A category is not under this parent' });
    }

    for (const [order, id] of input.ids.entries()) {
      await tx.update(kbCategories).set({ order }).where(eq(kbCategories.id, id));
    }

    return { ids: input.ids };
  });

export const kbCategoryProcedures = { list, get, create, update, remove, reorder };
