import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { POST_STATUSES, type PostStatus, REACTIONS } from '#/db/enums.ts';
import { kbArticles, kbCategories } from '#/db/schema/kb.ts';
import type { Website } from '../access.ts';
import { Attachment, Id, LongText, Name, SlugInput } from '../inputs.ts';
import { createSlug, freeSlug } from '../slugs.ts';
import { saveTranslations, TranslationInput } from '../translations/fields.ts';
import { articleColumns } from './rows.ts';

export const ArticleFields = z.object({
  title: Name.optional(),
  slug: SlugInput.optional(),
  summary: z.string().max(5000).optional(),
  content: LongText.optional(),
  categoryId: Id.optional(),
  status: z.enum(POST_STATUSES).optional(),
  isPrivate: z.boolean().optional(),
  scheduledAt: z.coerce.date().nullable().optional(),
  reactions: z.array(z.enum(REACTIONS)).max(REACTIONS.length).optional(),
  thumbnail: Attachment.nullable().optional(),
  attachments: z.array(Attachment).max(200).optional(),
  pdfAttachment: z
    .object({ pdf: Attachment, pages: z.array(Attachment).max(500).default([]) })
    .nullable()
    .optional(),
  translations: z.array(TranslationInput).max(50).optional(),
});
export type ArticleFields = z.infer<typeof ArticleFields>;

/** The category on the website: the article takes its topic from it. */
export const categoryOnWebsite = async (tx: Tx, websiteId: string, categoryId: string) => {
  const [category] = await tx
    .select({ id: kbCategories.id, topicId: kbCategories.topicId })
    .from(kbCategories)
    .where(and(eq(kbCategories.id, categoryId), eq(kbCategories.websiteId, websiteId)));

  if (!category) {
    throw new ORPCError('BAD_REQUEST', { message: 'The category is not on this website' });
  }

  return category;
};

/**
 * The columns a status change sets. Publishing stamps who and when, once; a
 * schedule needs a time in the future.
 */
export const statusChange = (
  member: PluginMember,
  status: PostStatus | undefined,
  scheduledAt: Date | null | undefined,
  current?: { publishedAt: Date | null },
) => {
  if (status === 'scheduled' && (!scheduledAt || scheduledAt <= new Date())) {
    throw new ORPCError('BAD_REQUEST', { message: 'Schedule it for a time in the future' });
  }

  if (status === 'published' && !current?.publishedAt) {
    return { publishedAt: new Date(), publishedBy: member.userId };
  }

  return {};
};

/** Creates an article on a locked website, in the category's topic. */
export const createArticle = async (
  tx: Tx,
  member: PluginMember,
  website: Website,
  { translations, ...fields }: ArticleFields & { title: string; categoryId: string },
) => {
  const category = await categoryOnWebsite(tx, website.id, fields.categoryId);
  const slug = await freeSlug(tx, kbArticles, website.id, createSlug(fields.slug || fields.title));
  const [article] = await tx
    .insert(kbArticles)
    .values({
      ...fields,
      ...statusChange(member, fields.status, fields.scheduledAt),
      slug,
      topicId: category.topicId,
      orgId: member.orgId,
      websiteId: website.id,
      createdBy: member.userId,
      updatedBy: member.userId,
    })
    .returning(articleColumns);

  if (!article) throw new ORPCError('INTERNAL_SERVER_ERROR');

  await saveTranslations(
    tx,
    { orgId: member.orgId, websiteId: website.id, objectType: 'kb_article', objectId: article.id },
    translations ?? [],
    website.language,
  );

  return article;
};

/** Sets the status of the website's articles among `ids`; returns those changed. */
export const setStatuses = async (
  tx: Tx,
  member: PluginMember,
  websiteId: string,
  { ids, status, scheduledAt }: { ids: string[]; status: PostStatus; scheduledAt?: Date | null },
) => {
  statusChange(member, status, scheduledAt);

  const rows = await tx
    .select({ id: kbArticles.id, publishedAt: kbArticles.publishedAt })
    .from(kbArticles)
    .where(and(eq(kbArticles.websiteId, websiteId), inArray(kbArticles.id, ids)));
  const changed: string[] = [];

  for (const row of rows) {
    await tx
      .update(kbArticles)
      .set({
        status,
        scheduledAt: status === 'scheduled' ? scheduledAt : null,
        ...statusChange(member, status, scheduledAt, row),
        updatedBy: member.userId,
        updatedAt: new Date(),
      })
      .where(eq(kbArticles.id, row.id));
    changed.push(row.id);
  }

  return changed;
};
