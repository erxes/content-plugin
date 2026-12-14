import { and, eq } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import type { Translatable } from '#/db/enums.ts';
import { menuItems, pages } from '#/db/schema/pages.ts';
import { categories, posts, tags } from '#/db/schema/posts.ts';
import { notTrashed } from '../posts/query.ts';

/** Each translatable table, and the rows in use: a post in the Trash takes no translation. */
const TABLES = {
  post: { table: posts, inUse: notTrashed },
  category: { table: categories, inUse: undefined },
  tag: { table: tags, inUse: undefined },
  page: { table: pages, inUse: undefined },
  menu: { table: menuItems, inUse: undefined },
};

/**
 * The website a translatable object belongs to, or undefined when there is no such object (or it
 * is a post in the Trash).
 */
export const websiteOfObject = async (tx: Tx, objectType: Translatable, objectId: string) => {
  const { table, inUse } = TABLES[objectType];

  const [row] = await tx
    .select({ websiteId: table.websiteId })
    .from(table)
    .where(and(eq(table.id, objectId), inUse));

  return row?.websiteId;
};
