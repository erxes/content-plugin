import { eq } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import type { Translatable } from '#/db/enums.ts';
import { menuItems, pages } from '#/db/schema/pages.ts';
import { categories, posts, tags } from '#/db/schema/posts.ts';
import type { Website } from '../access.ts';
import { type Actor, watchTranslations } from '../activity.ts';
import { publishPageTranslated } from '../pages/activity.ts';
import { publishPostTranslated } from '../posts/activity.ts';
import { publishStructureChanged } from '../websites/activity.ts';

/** The name of a category, tag or menu entry, which go on their website's timeline. */
const structureName = async (tx: Tx, objectType: 'category' | 'tag' | 'menu', id: string) => {
  if (objectType === 'menu') {
    const [item] = await tx
      .select({ name: menuItems.label })
      .from(menuItems)
      .where(eq(menuItems.id, id));

    return item?.name;
  }

  const table = objectType === 'category' ? categories : tags;
  const [row] = await tx.select({ name: table.name }).from(table).where(eq(table.id, id));

  return row?.name;
};

const publishTranslated = async (
  tx: Tx,
  actor: Actor,
  website: Website,
  objectType: Translatable,
  objectId: string,
  languages: string[],
) => {
  if (objectType === 'post') {
    const [post] = await tx
      .select({
        id: posts.id,
        websiteId: posts.websiteId,
        slug: posts.slug,
        title: posts.title,
        status: posts.status,
        authorKind: posts.authorKind,
        authorId: posts.authorId,
      })
      .from(posts)
      .where(eq(posts.id, objectId));

    if (post) await publishPostTranslated(tx, actor, post, languages);

    return;
  }

  if (objectType === 'page') {
    const [page] = await tx
      .select({ id: pages.id, name: pages.name, websiteId: pages.websiteId })
      .from(pages)
      .where(eq(pages.id, objectId));

    if (page) await publishPageTranslated(tx, actor, page, languages);

    return;
  }

  const objectName = await structureName(tx, objectType, objectId);

  if (objectName === undefined) return;

  await publishStructureChanged(
    tx,
    actor,
    website,
    languages.map((language) => ({
      objectType,
      objectId,
      objectName,
      action: 'translated' as const,
      language,
    })),
  );
};

/**
 * Runs `write`, a change to an object's translations, and publishes each language it changed: on
 * the post's or page's timeline, and for a category, tag or menu entry on its website's.
 */
export const translating = async <T>(
  tx: Tx,
  actor: Actor,
  website: Website,
  objectType: Translatable,
  objectId: string,
  write: () => Promise<T>,
) => {
  const watched = await watchTranslations(tx, objectType, objectId);
  const result = await write();
  const languages = await watched.changed();

  if (languages.length) {
    await publishTranslated(tx, actor, website, objectType, objectId, languages);
  }

  return result;
};
