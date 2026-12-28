import { ORPCError } from '@orpc/server';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { categoryAccess } from '#/db/schema/category-access.ts';
import { categories } from '#/db/schema/posts.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite } from '../access.ts';
import { trackFields } from '../activity.ts';
import { memberObject, recordChanges } from '../activity-log/record.ts';
import { Id, Ids } from '../inputs.ts';
import { live } from '../trash/live.ts';

const Assignment = z.object({ userId: z.string(), categoryIds: z.array(z.string()) });

/** The members a website limits to some of its categories, with theirs. */
const list = reads(PERMISSIONS.manage)
  .route({
    summary:
      "Lists the members a website limits to some of its categories, such as regional editors, with each one's categories",
  })
  .input(z.object({ websiteId: Id }))
  .output(z.array(Assignment))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);

    return tx
      .select({ userId: categoryAccess.userId, categoryIds: categoryAccess.categoryIds })
      .from(categoryAccess)
      .where(eq(categoryAccess.websiteId, website.id))
      .orderBy(asc(categoryAccess.updatedAt));
  });

/**
 * Limits a member to some of the website's categories and their subcategories; no categories
 * lifts the limit. Owners are never limited.
 */
const set = writes(PERMISSIONS.manage)
  .route({
    summary:
      "Limits a member on a website to the given categories and their subcategories: they see only those categories' posts and their own, and put posts only in them. An empty list lifts the limit",
  })
  .input(z.object({ websiteId: Id, userId: Id, categoryIds: Ids }))
  .output(Assignment)
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const categoryIds = [...new Set(input.categoryIds)];

    const where = and(
      eq(categoryAccess.websiteId, website.id),
      eq(categoryAccess.userId, input.userId),
    );

    const [current] = await tx
      .select({ categoryIds: categoryAccess.categoryIds })
      .from(categoryAccess)
      .where(where);

    await recordChanges(
      tx,
      member,
      memberObject(website.id, input.userId),
      { before: { categoryIds: current?.categoryIds ?? [] }, after: { categoryIds } },
      trackFields(['categoryIds']),
    );

    if (!categoryIds.length) {
      await tx.delete(categoryAccess).where(where);

      return { userId: input.userId, categoryIds };
    }

    const found = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(
        and(
          eq(categories.websiteId, website.id),
          inArray(categories.id, categoryIds),
          live(categories),
        ),
      );

    if (found.length !== categoryIds.length) {
      throw new ORPCError('BAD_REQUEST', { message: 'A category is not on this website' });
    }

    await tx
      .insert(categoryAccess)
      .values({ orgId: website.orgId, websiteId: website.id, userId: input.userId, categoryIds })
      .onConflictDoUpdate({
        target: [categoryAccess.orgId, categoryAccess.websiteId, categoryAccess.userId],
        set: { categoryIds, updatedAt: new Date() },
      });

    return { userId: input.userId, categoryIds };
  });

export const categoryAccessProcedures = { list, set };
