import { and, eq } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import type { Translatable } from '#/db/enums.ts';
import { menuItems, pages } from '#/db/schema/pages.ts';
import { categories, posts, tags } from '#/db/schema/posts.ts';
import { live } from '../trash/live.ts';

/** Each translatable table. */
const TABLES = { post: posts, category: categories, tag: tags, page: pages, menu: menuItems };

/**
 * The website a translatable object belongs to, or undefined when there is no such object or it
 * is in the Trash, which takes no translation.
 */
export const websiteOfObject = async (tx: Tx, objectType: Translatable, objectId: string) => {
  const table = TABLES[objectType];

  const [row] = await tx
    .select({ websiteId: table.websiteId })
    .from(table)
    .where(and(eq(table.id, objectId), live(table)));

  return row?.websiteId;
};
