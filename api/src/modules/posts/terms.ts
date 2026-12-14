import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { posts } from '#/db/schema/posts.ts';
import { writes } from '#/orpc.ts';
import { inOrder } from '#/sequence.ts';
import { requireAny, requireLanguage } from '../access.ts';
import { scopedCategories } from '../category-access/scope.ts';
import { Id, Ids } from '../inputs.ts';
import { requireNotEditedByOther } from '../locks/editors.ts';
import { publishPostChanged } from './activity.ts';
import { openAll } from './actions.ts';
import { postColumns } from './query.ts';
import { checkTerms } from './service.ts';

const ChangeTerms = z
  .object({
    ids: z.array(Id).min(1).max(500),
    addCategoryIds: Ids.default([]),
    removeCategoryIds: Ids.default([]),
    addTagIds: Ids.default([]),
    removeTagIds: Ids.default([]),
  })
  .refine(
    (input) =>
      [input.addCategoryIds, input.removeCategoryIds, input.addTagIds, input.removeTagIds].some(
        (ids) => ids.length > 0,
      ),
    { message: 'Give categories or tags to add or remove' },
  );

/** The ids with `add` put in and `remove` taken out, in their order. */
const changed = (ids: string[], add: string[], remove: string[]) =>
  [...new Set([...ids, ...add])].filter((id) => !remove.includes(id));

/**
 * Adds categories and tags to the posts and takes others off, leaving the rest each post has:
 * all of them or none. A member limited to some categories adds only theirs, keeps each post's
 * others, and leaves each post in one of theirs, as a save from the editor does.
 */
const changeTerms = writes(PERMISSIONS.view)
  .route({
    summary:
      "Adds categories and tags to up to 500 posts and removes others, keeping the rest of each post's, all or none; a member limited to some categories adds only theirs",
  })
  .input(ChangeTerms)
  .output(z.object({ ids: z.array(z.string()) }))
  .handler(async ({ input, context: { tx, member } }) => {
    requireAny(member, PERMISSIONS.edit, PERMISSIONS.approve);

    const { found, ids, websites, scopes } = await openAll(tx, member, input.ids);
    const added = { categoryIds: input.addCategoryIds, tagIds: input.addTagIds };

    await inOrder(websites, async (website) => {
      requireLanguage(member, website.language);
      await checkTerms(tx, website.id, added);
    });

    await requireNotEditedByOther(tx, member, 'post', ids);

    await inOrder(found, async (post) => {
      const categoryIds = scopedCategories(
        scopes.get(post.websiteId) ?? null,
        changed(post.categoryIds, input.addCategoryIds, input.removeCategoryIds),
        post.categoryIds,
      );

      const [updated] = await tx
        .update(posts)
        .set({
          categoryIds,
          tagIds: changed(post.tagIds, input.addTagIds, input.removeTagIds),
          updatedAt: new Date(),
        })
        .where(eq(posts.id, post.id))
        .returning(postColumns);

      if (updated) await publishPostChanged(tx, member, post, updated);
    });

    return { ids };
  });

export const postTermProcedures = { changeTerms };
