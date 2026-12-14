import { ORPCError } from '@orpc/server';
import { eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { PluginMember } from '@erxes/plugin-sdk';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { PAGE_STATUSES } from '#/db/enums.ts';
import { pages } from '#/db/schema/pages.ts';
import { writes } from '#/orpc.ts';
import { inOrder } from '#/sequence.ts';
import { openWebsite, requireLanguage } from '../access.ts';
import { Id } from '../inputs.ts';
import { removeLocks, requireNotEditedByOther } from '../locks/editors.ts';
import { checkParent } from '../parents.ts';
import { removeTranslations } from '../translations/fields.ts';
import { publishPageChanged, publishPageDeleted } from './activity.ts';
import { pageColumns } from './pages.ts';

const PageIds = z.array(Id).min(1).max(500);

/** Opens each of the pages, or refuses them all; with their websites. */
const openAll = async (tx: Tx, member: PluginMember, input: string[]) => {
  const ids = [...new Set(input)];

  // Locked, so two changes to the same pages at once apply one after the other.
  const found = await tx
    .select(pageColumns)
    .from(pages)
    .where(inArray(pages.id, ids))
    .for('update');

  if (found.length !== ids.length) throw new ORPCError('NOT_FOUND', { message: 'No such page' });

  const websites = await Promise.all(
    [...new Set(found.map((page) => page.websiteId))].map((websiteId) =>
      openWebsite(tx, member, websiteId),
    ),
  );

  return { found, ids, websites };
};

/** Publishes, unpublishes or moves the pages under another, all of them or none. */
const updateMany = writes(PERMISSIONS.manage)
  .route({
    summary:
      'Sets the status of up to 500 pages, or the page they sit under (null for none), all or none',
  })
  .input(
    z
      .object({
        ids: PageIds,
        status: z.enum(PAGE_STATUSES).optional(),
        parentId: Id.nullable().optional(),
      })
      .refine((input) => input.status !== undefined || input.parentId !== undefined, {
        message: 'Give a status or a parent',
      }),
  )
  .output(z.object({ ids: z.array(z.string()) }))
  .handler(async ({ input: { ids: asked, status, parentId }, context: { tx, member } }) => {
    const { found, ids, websites } = await openAll(tx, member, asked);

    for (const website of websites) requireLanguage(member, website.language);

    await requireNotEditedByOther(tx, member, 'page', ids);

    // One at a time, so a page moved under another is checked against the moves before it.
    await inOrder(found, async (page) => {
      if (parentId) await checkParent(tx, pages, page.websiteId, parentId, page.id);

      const [updated] = await tx
        .update(pages)
        .set({ status, parentId, updatedAt: new Date() })
        .where(eq(pages.id, page.id))
        .returning(pageColumns);

      if (updated) await publishPageChanged(tx, member, page, updated, []);
    });

    return { ids };
  });

/** Deletes all of them or none. */
const removeMany = writes(PERMISSIONS.manage)
  .route({ summary: 'Deletes up to 500 pages and their translations, all or none' })
  .input(z.object({ ids: PageIds }))
  .output(z.object({ deletedCount: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const { found, ids } = await openAll(tx, member, input.ids);

    await removeTranslations(tx, 'page', ids);
    await removeLocks(tx, 'page', ids);
    await tx.delete(pages).where(inArray(pages.id, ids));
    await inOrder(found, (page) => publishPageDeleted(tx, member, page));

    return { deletedCount: ids.length };
  });

export const pageBulkProcedures = { updateMany, removeMany };
