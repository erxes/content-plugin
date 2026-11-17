import { LIST_MAX } from '@erxes/core-contract';
import { ORPCError } from '@orpc/server';
import { count, eq, sql } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import { fieldGroups, menuItems } from '#/db/schema/pages.ts';
import { categories, postTypes } from '#/db/schema/posts.ts';
import { websites } from '#/db/schema/websites.ts';

export { LIST_MAX };

const NOUNS = new Map<unknown, string>([
  [categories, 'categories'],
  [menuItems, 'menu entries'],
  [postTypes, 'post types'],
  [fieldGroups, 'field groups'],
]);

/**
 * Categories, menu entries, post types and field groups are read whole (core's `listOf`), so a
 * website holds at most `LIST_MAX` of each. Call it on a locked website, so two adds can't both
 * take the last place.
 */
export const checkRoom = async (
  tx: Tx,
  table: typeof categories | typeof menuItems | typeof postTypes | typeof fieldGroups,
  websiteId: string,
) => {
  const [row] = await tx
    .select({ total: count() })
    .from(table)
    .where(eq(table.websiteId, websiteId));

  if ((row?.total ?? 0) >= LIST_MAX) {
    throw new ORPCError('LIMIT_EXCEEDED', {
      status: 400,
      message: `A website holds at most ${LIST_MAX} ${NOUNS.get(table) ?? 'of these'}`,
    });
  }
};

/**
 * Websites are read whole too, so an organisation holds at most `LIST_MAX`. The lock, held to
 * the end of the transaction, keeps two adds from both taking the last place.
 */
export const checkWebsiteRoom = async (tx: Tx, orgId: string) => {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`content_websites:${orgId}`}, 0))`,
  );

  const [row] = await tx.select({ total: count() }).from(websites);

  if ((row?.total ?? 0) >= LIST_MAX) {
    throw new ORPCError('LIMIT_EXCEEDED', {
      status: 400,
      message: `An organisation holds at most ${LIST_MAX} websites`,
    });
  }
};
