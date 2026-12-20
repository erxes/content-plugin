import { ORPCError } from '@orpc/server';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { POST_STATUSES } from '#/db/enums.ts';
import { posts } from '#/db/schema/posts.ts';
import { translations } from '#/db/schema/translations.ts';
import { writes } from '#/orpc.ts';
import { openWebsite, requireAny, requireLanguage } from '../access.ts';
import { Id } from '../inputs.ts';
import { publishPostChanged, publishPostCreated, publishStatuses } from './activity.ts';
import { approveReviews, reviewEnded } from '../reviews/notices.ts';
import { queueWatermark } from '../watermarks/job.ts';
import { createdEvents, recordPostEvents, statusEvents } from './events.ts';
import { queueNotify } from './notify.ts';
import { openAll, openPost } from './open.ts';
import { requireStatusChange } from './posts.ts';
import { Post, postColumns } from './query.ts';
import { queueSettle } from './schedule.ts';
import { createPost } from './service.ts';
import { inOrder } from '#/sequence.ts';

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

    const moved = await tx
      .update(posts)
      .set({
        status: input.status,
        ...reviewEnded(input.status),
        ...(input.status === 'published'
          ? // A post going live from a draft or a schedule takes now; a live or archived one keeps its date.
            {
              publishedAt: sql`case when ${posts.status} in ('draft', 'scheduled') then now() else coalesce(${posts.publishedAt}, now()) end`,
            }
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

    const changes = moved.map((post) => ({ before: before.get(post.id) ?? post.status, post }));

    await publishStatuses(tx, member, changes);
    await recordPostEvents(tx, member.orgId, member.userId, statusEvents(changes));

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
        seoKeywords: post.seoKeywords,
        seoImage: post.seoImage,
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
    await recordPostEvents(tx, member.orgId, member.userId, createdEvents(copy));

    return copy;
  });

export const postActionProcedures = { setStatus, toggleFeatured, duplicate };
