import { eq } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import type { Translatable } from '#/db/enums.ts';
import { pages } from '#/db/schema/pages.ts';
import { posts } from '#/db/schema/posts.ts';
import { type Actor, watchTranslations } from '../activity.ts';
import { publishPageTranslated } from '../pages/activity.ts';
import { publishPostTranslated } from '../posts/activity.ts';

/**
 * Runs `write`, a change to an object's translations, and puts each language it changed on the
 * timeline of a post or page; other objects have none.
 */
export const translating = async <T>(
  tx: Tx,
  actor: Actor,
  objectType: Translatable,
  objectId: string,
  write: () => Promise<T>,
) => {
  if (objectType !== 'post' && objectType !== 'page') return write();

  const watched = await watchTranslations(tx, objectType, objectId);
  const result = await write();
  const languages = await watched.changed();

  if (!languages.length) return result;

  if (objectType === 'post') {
    const [post] = await tx
      .select({
        id: posts.id,
        title: posts.title,
        authorKind: posts.authorKind,
        authorId: posts.authorId,
      })
      .from(posts)
      .where(eq(posts.id, objectId));

    if (post) await publishPostTranslated(tx, actor, post, languages);
  } else {
    const [page] = await tx
      .select({ id: pages.id, name: pages.name, websiteId: pages.websiteId })
      .from(pages)
      .where(eq(pages.id, objectId));

    if (page) await publishPageTranslated(tx, actor, page, languages);
  }

  return result;
};
