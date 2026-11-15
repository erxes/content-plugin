import { eq } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import type { Translatable } from '#/db/enums.ts';
import { menuItems, pages } from '#/db/schema/pages.ts';
import { kbArticles, kbCategories, kbTopics } from '#/db/schema/kb.ts';
import { categories, posts, tags } from '#/db/schema/posts.ts';

const TABLES = {
  post: posts,
  category: categories,
  tag: tags,
  page: pages,
  menu: menuItems,
  kb_topic: kbTopics,
  kb_category: kbCategories,
  kb_article: kbArticles,
};

/** The website a translatable object belongs to, or undefined when there is no such object. */
export const websiteOfObject = async (tx: Tx, objectType: Translatable, objectId: string) => {
  const table = TABLES[objectType];
  const [row] = await tx
    .select({ websiteId: table.websiteId })
    .from(table)
    .where(eq(table.id, objectId));

  return row?.websiteId;
};
