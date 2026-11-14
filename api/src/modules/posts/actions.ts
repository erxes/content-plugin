import { ORPCError } from '@orpc/server';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { POST_STATUSES } from '#/db/enums.ts';
import { posts } from '#/db/schema/posts.ts';
import { translations } from '#/db/schema/translations.ts';
import { writes } from '#/orpc.ts';
import { openWebsite, requireAny, requireAuthorAccess, requireLanguage } from '../access.ts';
import { Id } from '../inputs.ts';
import { Removed } from '../outputs.ts';
import { removeTranslations } from '../translations/fields.ts';
import { openPost, requireStatusChange } from './posts.ts';
import { Post, postColumns } from './query.ts';
import { createPost } from './service.ts';

const remove = writes(PERMISSIONS.delete)
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    await openPost(tx, member, input.id);
    await removeTranslations(tx, 'post', [input.id]);
    await tx.delete(posts).where(eq(posts.id, input.id));

    return { id: input.id };
  });

/** Deletes all of them or none: one the member may not delete stops the whole call. */
const removeMany = writes(PERMISSIONS.delete)
  .input(z.object({ ids: z.array(Id).min(1).max(500) }))
  .output(z.object({ deletedCount: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const ids = [...new Set(input.ids)];
    const found = await tx.select(postColumns).from(posts).where(inArray(posts.id, ids));

    if (found.length !== ids.length) throw new ORPCError('NOT_FOUND', { message: 'No such post' });

    for (const websiteId of new Set(found.map((post) => post.websiteId))) {
      await openWebsite(tx, member, websiteId);
    }

    for (const post of found) requireAuthorAccess(member, post);

    await removeTranslations(tx, 'post', ids);
    await tx.delete(posts).where(inArray(posts.id, ids));

    return { deletedCount: ids.length };
  });

const setStatus = writes(PERMISSIONS.view)
  .input(z.object({ id: Id, status: z.enum(POST_STATUSES) }))
  .output(Post)
  .handler(async ({ input, context: { tx, member } }) => {
    const { post, website } = await openPost(tx, member, input.id);

    requireStatusChange(member, input.status);
    requireLanguage(member, website.language);

    const [updated] = await tx
      .update(posts)
      .set({
        status: input.status,
        ...(input.status === 'published' && !post.publishedAt ? { publishedAt: new Date() } : {}),
      })
      .where(eq(posts.id, post.id))
      .returning(postColumns);

    if (!updated) throw new ORPCError('NOT_FOUND', { message: 'No such post' });

    return updated;
  });

const toggleFeatured = writes(PERMISSIONS.view)
  .input(z.object({ id: Id }))
  .output(Post)
  .handler(async ({ input, context: { tx, member } }) => {
    const { post, website } = await openPost(tx, member, input.id);

    requireAny(member, PERMISSIONS.edit, PERMISSIONS.approve);
    requireLanguage(member, website.language);

    const [updated] = await tx
      .update(posts)
      .set({ featured: !post.featured, featuredAt: post.featured ? null : new Date() })
      .where(eq(posts.id, post.id))
      .returning(postColumns);

    if (!updated) throw new ORPCError('NOT_FOUND', { message: 'No such post' });

    return updated;
  });

/**
 * A draft copy by the member: title and translations get " (Copy)", the slug
 * and number are new, and views, reactions and dates start over.
 */
const duplicate = writes(PERMISSIONS.view)
  .input(z.object({ id: Id }))
  .output(Post)
  .handler(async ({ input, context: { tx, member } }) => {
    requireAny(member, PERMISSIONS.publish, PERMISSIONS.submit);

    const { post } = await openPost(tx, member, input.id);
    const website = await openWebsite(tx, member, post.websiteId, { lock: true });

    requireLanguage(member, website.language);

    const copy = await createPost(
      tx,
      website,
      {
        title: `${post.title} (Copy)`,
        content: post.content,
        excerpt: post.excerpt,
        status: 'draft',
        categoryIds: post.categoryIds,
        tagIds: post.tagIds,
        seoTitle: post.seoTitle,
        seoDescription: post.seoDescription,
        reactions: post.reactions,
        thumbnail: post.thumbnail,
        images: post.images,
        video: post.video,
        audio: post.audio,
        documents: post.documents,
        attachments: post.attachments,
        pdfAttachment: post.pdfAttachment,
        videoUrl: post.videoUrl,
        customFieldsData: post.customFieldsData,
      },
      { kind: 'member', id: member.userId },
      post.type,
    );

    await tx.execute(sql`
      insert into ${translations} (id, org_id, website_id, object_type, object_id, language, title, content, excerpt, custom_fields_data)
      select gen_random_uuid()::text, org_id, website_id, object_type, ${copy.id}, language,
        case when title = '' then '' else title || ' (Copy)' end, content, excerpt, custom_fields_data
      from ${translations}
      where ${and(eq(translations.objectType, 'post'), eq(translations.objectId, post.id))}`);

    return copy;
  });

export const postActionProcedures = { remove, removeMany, setStatus, toggleFeatured, duplicate };
