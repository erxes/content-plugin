import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, arrayOverlaps, eq, inArray, sql } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { categoryAccess } from '#/db/schema/category-access.ts';
import { categories, posts } from '#/db/schema/posts.ts';
import { writes } from '#/orpc.ts';
import { inOrder } from '#/sequence.ts';
import { openWebsite } from '../access.ts';
import { BatchIds, Id } from '../inputs.ts';
import { Removed } from '../outputs.ts';
import { live } from '../trash/live.ts';
import { publishStructureChanged } from '../websites/activity.ts';

/** What happens to the posts and the categories under a category moved to the Trash. */
const Choices = z.object({
  /** The category its posts move to; left out, they are left without it. */
  postsTo: Id.nullable().optional(),
  /** `lift` moves the categories under it up to its own parent; `trash` trashes them too. */
  children: z.enum(['lift', 'trash']).default('lift'),
});

type Choices = z.infer<typeof Choices>;

/** The array without the ids, in its order. */
const without = (column: PgColumn, ids: string[]) =>
  sql`array(select c from unnest(${column}) with ordinality as u(c, n)
    where c <> all(${sql.param(ids)}::text[]) order by n)`;

/** The asked categories, in use and all on one website the member may open. */
const openAll = async (tx: Tx, member: PluginMember, ids: string[]) => {
  const found = await tx
    .select({ id: categories.id, websiteId: categories.websiteId })
    .from(categories)
    .where(and(inArray(categories.id, ids), live(categories)));

  const websiteIds = [...new Set(found.map((category) => category.websiteId))];
  const [websiteId] = websiteIds;

  if (found.length !== ids.length || !websiteId) {
    throw new ORPCError('NOT_FOUND', { message: 'No such category' });
  }

  if (websiteIds.length > 1) {
    throw new ORPCError('BAD_REQUEST', { message: 'The categories are on different websites' });
  }

  return openWebsite(tx, member, websiteId);
};

/** The ids with, for `trash`, every category under them. */
const goneWith = (tree: { id: string; parentId: string | null }[], ids: string[], all: boolean) => {
  const gone = new Set(ids);

  // Each pass takes in the children of what is in; it stops once a pass adds none.
  for (let grew = all; grew;) {
    grew = false;

    for (const category of tree) {
      if (category.parentId && gone.has(category.parentId) && !gone.has(category.id)) {
        gone.add(category.id);
        grew = true;
      }
    }
  }

  return gone;
};

/**
 * Moves the categories to the Trash as the member chose: their posts lose them for good, and gain
 * `postsTo` if given; the categories under them move up past every trashed one, or go too.
 * Returns how many went to the Trash.
 */
const trashCategories = async (
  tx: Tx,
  member: PluginMember,
  ids: string[],
  { postsTo, children }: Choices,
) => {
  const asked = [...new Set(ids)];
  const website = await openAll(tx, member, asked);

  const tree = await tx
    .select({ id: categories.id, parentId: categories.parentId, name: categories.name })
    .from(categories)
    .where(and(eq(categories.websiteId, website.id), live(categories)));

  const parentOf = new Map(tree.map((category) => [category.id, category.parentId]));
  const gone = goneWith(tree, asked, children === 'trash');
  const goneIds = [...gone];

  if (postsTo && (gone.has(postsTo) || !parentOf.has(postsTo))) {
    throw new ORPCError('BAD_REQUEST', {
      message: 'Move the posts to a category of this website that stays',
    });
  }

  const above = (id: string | null): string | null =>
    id && gone.has(id) ? above(parentOf.get(id) ?? null) : id;

  // Only `lift` leaves categories under trashed ones.
  await inOrder(
    tree.filter(
      (category) => category.parentId && gone.has(category.parentId) && !gone.has(category.id),
    ),
    (category) =>
      tx
        .update(categories)
        .set({ parentId: above(category.parentId) })
        .where(eq(categories.id, category.id)),
  );

  const gained = postsTo
    ? sql` || case when ${postsTo} = any(${posts.categoryIds}) then '{}'::text[]
        else array[${postsTo}]::text[] end`
    : sql``;

  // Posts in the Trash too: restoring one brings back no trashed category.
  await tx
    .update(posts)
    .set({ categoryIds: sql`${without(posts.categoryIds, goneIds)}${gained}` })
    .where(and(eq(posts.websiteId, website.id), arrayOverlaps(posts.categoryIds, goneIds)));
  // Members limited to them stay limited, to their other categories or else their own posts.
  await tx
    .update(categoryAccess)
    .set({ categoryIds: without(categoryAccess.categoryIds, goneIds) })
    .where(
      and(
        eq(categoryAccess.websiteId, website.id),
        arrayOverlaps(categoryAccess.categoryIds, goneIds),
      ),
    );
  await tx
    .update(categories)
    .set({ deletedAt: new Date(), deletedBy: member.userId })
    .where(inArray(categories.id, goneIds));
  await publishStructureChanged(
    tx,
    member,
    website,
    tree
      .filter((category) => gone.has(category.id))
      .map((category) => ({
        objectType: 'category' as const,
        objectId: category.id,
        objectName: category.name,
        action: 'deleted' as const,
      })),
  );

  return goneIds.length;
};

const remove = writes(PERMISSIONS.manage)
  .route({
    summary:
      'Moves a category to the Trash, where it can be restored for 30 days: its posts lose it, or move to `postsTo`; the categories under it move up to its parent, or with `children: trash` go too',
  })
  .input(Choices.extend({ id: Id }))
  .output(Removed)
  .handler(async ({ input: { id, ...choices }, context: { tx, member } }) => {
    await trashCategories(tx, member, [id], choices);

    return { id };
  });

const removeMany = writes(PERMISSIONS.manage)
  .route({
    summary:
      'Moves up to 500 categories of one website to the Trash, all or none, as `remove` does each; answers how many went, those under them included',
  })
  .input(Choices.extend({ ids: BatchIds }))
  .output(z.object({ deletedCount: z.number() }))
  .handler(async ({ input: { ids, ...choices }, context: { tx, member } }) => ({
    deletedCount: await trashCategories(tx, member, ids, choices),
  }));

export const categoryRemoveProcedures = { remove, removeMany };
