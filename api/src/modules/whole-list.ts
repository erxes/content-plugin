import { LIST_MAX } from '@erxes/core-contract';
import { ORPCError } from '@orpc/server';
import { count, eq } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import type { menuItems } from '#/db/schema/pages.ts';
import { categories } from '#/db/schema/posts.ts';

export { LIST_MAX };

/**
 * Categories and menu entries are read whole (core's `listOf`), so a website holds at most
 * `LIST_MAX` of each. Call it on a locked website, so two adds can't both take the last place.
 */
export const checkRoom = async (
  tx: Tx,
  table: typeof categories | typeof menuItems,
  websiteId: string,
) => {
  const [row] = await tx
    .select({ total: count() })
    .from(table)
    .where(eq(table.websiteId, websiteId));

  if ((row?.total ?? 0) >= LIST_MAX) {
    const noun = table === categories ? 'categories' : 'menu entries';

    throw new ORPCError('LIMIT_EXCEEDED', {
      status: 400,
      message: `A website holds at most ${LIST_MAX} ${noun}`,
    });
  }
};
