import { ORPCError } from '@orpc/server';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { PluginMember } from '@erxes/plugin-sdk';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { POST_STATUSES } from '#/db/enums.ts';
import { posts } from '#/db/schema/posts.ts';
import { translations } from '#/db/schema/translations.ts';
import { writes } from '#/orpc.ts';
import { openWebsite, requireAny, requireLanguage } from '../access.ts';
import { categoryScopes, requirePostAccess } from '../category-access/scope.ts';
import { Id } from '../inputs.ts';
import { Removed } from '../outputs.ts';
import { removeLocks } from '../locks/editors.ts';
import { removeTranslations } from '../translations/fields.ts';
import {
  publishPostChanged,
  publishPostCreated,
  publishPostsDeleted,
  publishStatuses,
} from './activity.ts';
import { approveReviews, reviewEnded } from '../reviews/notices.ts';
import { queueWatermark } from '../watermarks/job.ts';
import { requireAuthorToGoLive } from './authors.ts';
import { queueNotify } from './notify.ts';
import { openPost, requireStatusChange } from './posts.ts';
import { Post, postColumns } from './query.ts';
import { queueSettle } from './schedule.ts';
import { createPost } from './service.ts';
import { inOrder } from '#/sequence.ts';

/**
 * Opens each of the posts the member may change, or refuses them all; with their websites and
 * the member's category limits on them.
 */
export const openAll = async (tx: Tx, member: PluginMember, input: string[]) => {
  const ids = [...new Set(input)];

  // Locked, so two changes to the same posts at once apply one after the other.
  const found = await tx
    .select(postColumns)
    .from(posts)
    .where(inArray(posts.id, ids))
    .for('update');

  if (found.length !== ids.length) throw new ORPCError('NOT_FOUND', { message: 'No such post' });

  const websiteIds = [...new Set(found.map((post) => post.websiteId))];

  const websites = await Promise.all(
    websiteIds.map((websiteId) => openWebsite(tx, member, websiteId)),
  );

  const scopes = await categoryScopes(tx, member, websiteIds);

  for (const post of found) requirePostAccess(member, scopes, post);

  return { found, ids: found.map((post) => post.id), websites, scopes };
};

const remove = writes(PERMISSIONS.delete)
  .route({ summary: 'Deletes a post and its translations' })
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    const { post } = await openPost(tx, member, input.id);

    await removeTranslations(tx, 'post', [input.id]);
    await removeLocks(tx, 'post', [input.id]);
    await tx.delete(posts).where(eq(posts.id, input.id));
    await publishPostsDeleted(tx, member, [post]);

    return { id: input.id };
  });

/** Deletes all of them or none: one the member may not delete stops the whole call. */
const removeMany = writes(PERMISSIONS.delete)
  .route({
    summary:
      'Deletes up to 500 posts, all or none: one the member may not delete stops the whole call',
  })
  .input(z.object({ ids: z.array(Id).min(1).max(500) }))
  .output(z.object({ deletedCount: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const { found, ids } = await openAll(tx, member, input.ids);

    await removeTranslations(tx, 'post', ids);
    await removeLocks(tx, 'post', ids);
    await tx.delete(posts).where(inArray(posts.id, ids));
    await publishPostsDeleted(tx, member, found);

    return { deletedCount: ids.length };
  });

/** Sets the status of all the posts or none; publishing stamps the first publish time. */
const setStatus = writes(PERMISSIONS.view)
  .route({
    summary:
      'Sets the status (draft, published, scheduled or archived) of up to 500 posts, all or none; publishing stamps the first publish time',
  })
  .input(z.object({ ids: z.array(Id).min(1).max(500), status: z.enum(POST_STATUSES) }))
  .output(z.object({ ids: z.array(z.string()) }))
  .handler(async ({ input, context: { tx, member } }) => {
    requireStatusChange(member, input.status);

    const { found, ids, websites } = await openAll(tx, member, input.ids);

    for (const website of websites) requireLanguage(member, website.language);

    for (const post of found) requireAuthorToGoLive(post.status, { ...post, status: input.status });

    const moved = await tx
      .update(posts)
      .set({
        status: input.status,
        ...reviewEnded(input.status),
        ...(input.status === 'published'
          ? { publishedAt: sql`coalesce(${posts.publishedAt}, now())` }
          : {}),
      })
      .where(inArray(posts.id, ids))
      .returning(postColumns);

    const before = new Map(found.map((post) => [post.id, post.status]));
    const wasLive = new Set(found.filter((post) => post.publishedAt).map((post) => post.id));

    // Core queues each job in this transaction, one call at a time.
    await inOrder(moved, async (post) => {
      await queueNotify(tx, member.orgId, post, wasLive.has(post.id));
      await queueSettle(tx, member.orgId, post);
      await queueWatermark(tx, member.orgId, post);
    });

    await publishStatuses(
      tx,
      member,
      moved.map((post) => ({ before: before.get(post.id) ?? post.status, post })),
    );

    await approveReviews(
      tx,
      member,
      found.map((post) => ({ before: post, status: input.status })),
    );

    return { ids };
  });

const toggleFeatured = writes(PERMISSIONS.view)
  .route({ summary: 'Features a post, or unfeatures it when it is featured' })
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

    await publishPostChanged(tx, member, post, updated);

    return updated;
  });

/**
 * A draft copy by the member: title and translations get " (Copy)", the slug
 * and number are new, and views, reactions and dates start over.
 */
const duplicate = writes(PERMISSIONS.view)
  .route({
    summary:
      'Copies a post as a new draft by the member, with " (Copy)" on its title and a new slug and number',
  })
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
    await publishPostCreated(tx, member, copy, post);

    return copy;
  });

export const postActionProcedures = { remove, removeMany, setStatus, toggleFeatured, duplicate };
