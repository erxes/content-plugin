import { ORPCError } from '@orpc/server';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { postTypeAccess } from '#/db/schema/post-type-access.ts';
import { postTypes } from '#/db/schema/posts.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite } from '../access.ts';
import { trackFields } from '../activity.ts';
import { memberObject, recordChanges } from '../activity-log/record.ts';
import { Id, Ids } from '../inputs.ts';
import { allowedTypes } from '../post-scope.ts';

const Assignment = z.object({ userId: z.string(), typeIds: z.array(z.string()) });

/** The members a website limits to some of its post types, with theirs. */
const list = reads(PERMISSIONS.manage)
  .route({
    summary:
      "Lists the members a website limits to some of its post types, with each one's: `post` for plain posts, else post type ids",
  })
  .input(z.object({ websiteId: Id }))
  .output(z.array(Assignment))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);

    return tx
      .select({ userId: postTypeAccess.userId, typeIds: postTypeAccess.typeIds })
      .from(postTypeAccess)
      .where(eq(postTypeAccess.websiteId, website.id))
      .orderBy(asc(postTypeAccess.updatedAt));
  });

/** The signed-in member's own limit, so the UI offers only what the API would take. */
const mine = reads(PERMISSIONS.view)
  .route({
    summary:
      'Returns the post types the signed-in member is limited to on a website: `post` for plain posts, else post type ids; null when they are not limited',
  })
  .input(z.object({ websiteId: Id }))
  .output(z.object({ typeIds: z.array(z.string()).nullable() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const allowed = await allowedTypes(tx, member, website.id);

    return { typeIds: allowed && [...allowed] };
  });

/** Limits a member to some of the website's post types; none lifts the limit. */
const set = writes(PERMISSIONS.manage)
  .route({
    summary:
      'Limits a member on a website to the given post types (`post` for plain posts, else post type ids): they see, write, change and delete only posts of those types, as far as their role allows. An empty list lifts the limit',
  })
  .input(z.object({ websiteId: Id, userId: Id, typeIds: Ids }))
  .output(Assignment)
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const typeIds = [...new Set(input.typeIds)];

    const where = and(
      eq(postTypeAccess.websiteId, website.id),
      eq(postTypeAccess.userId, input.userId),
    );

    const [current] = await tx
      .select({ typeIds: postTypeAccess.typeIds })
      .from(postTypeAccess)
      .where(where);

    await recordChanges(
      tx,
      member,
      memberObject(website.id, input.userId),
      { before: { typeIds: current?.typeIds ?? [] }, after: { typeIds } },
      trackFields(['typeIds']),
    );

    if (!typeIds.length) {
      await tx.delete(postTypeAccess).where(where);

      return { userId: input.userId, typeIds };
    }

    const own = typeIds.filter((id) => id !== 'post');

    const found = own.length
      ? await tx
          .select({ id: postTypes.id })
          .from(postTypes)
          .where(and(eq(postTypes.websiteId, website.id), inArray(postTypes.id, own)))
      : [];

    if (found.length !== own.length) {
      throw new ORPCError('BAD_REQUEST', { message: 'A post type is not on this website' });
    }

    await tx
      .insert(postTypeAccess)
      .values({ orgId: website.orgId, websiteId: website.id, userId: input.userId, typeIds })
      .onConflictDoUpdate({
        target: [postTypeAccess.orgId, postTypeAccess.websiteId, postTypeAccess.userId],
        set: { typeIds, updatedAt: new Date() },
      });

    return { userId: input.userId, typeIds };
  });

export const postTypeAccessProcedures = { list, mine, set };
