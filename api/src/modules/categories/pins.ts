import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { POST_STATUSES } from '#/db/enums.ts';
import { categories, posts } from '#/db/schema/posts.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite } from '../access.ts';
import { recordActivity } from '../activity-log/record.ts';
import { Id } from '../inputs.ts';
import { ofTypes, postScopes, type PostScopes } from '../post-scope.ts';
import { notTrashed } from '../posts/query.ts';
import { live } from '../trash/live.ts';

/** How many posts a category keeps at its top. */
export const MAX_PINS = 20;

const PinnedPost = z.object({
  id: z.string(),
  title: z.string(),
  status: z.enum(POST_STATUSES),
  publishedAt: z.date().nullable(),
});

/**
 * The category, on a website the member may open and among their categories when limited; with
 * their limits there.
 */
const openCategory = async (tx: Tx, member: PluginMember, id: string) => {
  const [category] = await tx
    .select({
      id: categories.id,
      name: categories.name,
      websiteId: categories.websiteId,
      pinnedPostIds: categories.pinnedPostIds,
    })
    .from(categories)
    .where(and(eq(categories.id, id), live(categories)));

  if (!category) throw new ORPCError('NOT_FOUND', { message: 'No such category' });

  await openWebsite(tx, member, category.websiteId);

  const scopes = await postScopes(tx, member, [category.websiteId]);
  const allowed = scopes.categories.get(category.websiteId);

  if (allowed && !allowed.has(category.id)) {
    throw new ORPCError('FORBIDDEN', { message: 'This category is not one of yours' });
  }

  return { category, scopes };
};

/** The pinned posts still in the category and in use, of the member's post types, in their order. */
const pinnedPosts = async (
  tx: Tx,
  category: { id: string; pinnedPostIds: string[] },
  scopes: PostScopes,
) => {
  if (!category.pinnedPostIds.length) return [];

  const rows = await tx
    .select({
      id: posts.id,
      title: posts.title,
      status: posts.status,
      publishedAt: posts.publishedAt,
    })
    .from(posts)
    .where(
      and(
        inArray(posts.id, category.pinnedPostIds),
        notTrashed,
        ofTypes(scopes),
        sql`${category.id} = any(${posts.categoryIds})`,
      ),
    );

  const byId = new Map(rows.map((row) => [row.id, row]));

  return category.pinnedPostIds.flatMap((id) => byId.get(id) ?? []);
};

/** The pins of other post types than the member's: their save keeps them, as they can't see them. */
const hiddenPins = async (
  tx: Tx,
  category: { id: string; pinnedPostIds: string[] },
  scopes: PostScopes,
) => {
  if (!scopes.types.size) return [];

  const all = await pinnedPosts(tx, category, { categories: new Map(), types: new Map() });
  const seen = await pinnedPosts(tx, category, scopes);
  const seenIds = new Set(seen.map((post) => post.id));

  return all.map((post) => post.id).filter((id) => !seenIds.has(id));
};

const get = reads(PERMISSIONS.view)
  .route({ summary: "A category's pinned posts, in the order they lead its list" })
  .input(z.object({ id: Id }))
  .output(z.array(PinnedPost))
  .handler(async ({ input, context: { tx, member } }) => {
    const { category, scopes } = await openCategory(tx, member, input.id);

    return pinnedPosts(tx, category, scopes);
  });

/** Puts these posts at the top of the category in this order; an empty list unpins them all. */
const set = writes(PERMISSIONS.approve)
  .route({
    summary: `Pins up to ${MAX_PINS} of a category's posts to the top of its list, in this order; the rest follow newest first`,
  })
  .input(z.object({ id: Id, postIds: z.array(Id).max(MAX_PINS) }))
  .output(z.array(PinnedPost))
  .handler(async ({ input, context: { tx, member } }) => {
    const { category, scopes } = await openCategory(tx, member, input.id);
    const postIds = [...new Set(input.postIds)];

    const found = postIds.length
      ? await tx
          .select({ id: posts.id })
          .from(posts)
          .where(
            and(
              eq(posts.websiteId, category.websiteId),
              inArray(posts.id, postIds),
              notTrashed,
              ofTypes(scopes),
              sql`${category.id} = any(${posts.categoryIds})`,
            ),
          )
      : [];

    if (found.length !== postIds.length) {
      throw new ORPCError('BAD_REQUEST', { message: 'Pin only posts in this category' });
    }

    const pinned = [...postIds, ...(await hiddenPins(tx, category, scopes))];

    if (pinned.length > MAX_PINS) {
      throw new ORPCError('BAD_REQUEST', {
        message: `A category has at most ${MAX_PINS} pins, other post types' included`,
      });
    }

    await tx
      .update(categories)
      .set({ pinnedPostIds: pinned, updatedAt: new Date() })
      .where(eq(categories.id, category.id));

    // Which posts, in which order, is the list itself: the log says only that it changed.
    if (pinned.join() !== category.pinnedPostIds.join()) {
      await recordActivity(tx, member, [
        {
          websiteId: category.websiteId,
          objectType: 'category',
          objectId: category.id,
          objectName: category.name,
          action: 'changed',
          field: 'pinnedPostIds',
        },
      ]);
    }

    return pinnedPosts(tx, { id: category.id, pinnedPostIds: pinned }, scopes);
  });

export const categoryPinProcedures = { get, set };
