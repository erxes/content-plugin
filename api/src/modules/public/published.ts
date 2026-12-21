import { and, eq, inArray, like, or, sql, type SQL } from 'drizzle-orm';
import { type PgTable, unionAll } from 'drizzle-orm/pg-core';
import { type Tx, withOrg } from '#/db/client.ts';
import { banners } from '#/db/schema/banners.ts';
import { menuItems, pages } from '#/db/schema/pages.ts';
import { categories, postReferences, posts, tags } from '#/db/schema/posts.ts';
import { customFieldsText, hasCustomFields, namesFiles } from '#/db/schema/references.ts';
import { translationReferences, translations } from '#/db/schema/translations.ts';
import { notTrashed } from '../posts/query.ts';
import { live } from '../trash/live.ts';
import { websites } from '#/db/schema/websites.ts';

const mentions = (table: PgTable, text: string) => sql`strpos(${table}::text, ${text}) > 0`;

/** A `like` pattern for `text` anywhere, with its `%`, `_` and backslashes taken as they are. */
const containing = (text: string) => `%${text.replaceAll(/[\\%_]/gu, (char) => `\\${char}`)}%`;

const livePosts = (tx: Tx) =>
  tx
    .select({ id: posts.id })
    .from(posts)
    .where(and(eq(posts.status, 'published'), notTrashed));

const publishedPages = (tx: Tx) =>
  tx
    .select({ id: pages.id })
    .from(pages)
    .where(and(eq(pages.status, 'published'), live(pages)));

const activeCategories = (tx: Tx) =>
  tx
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.status, 'active'), live(categories)));

const shownTranslation = (tx: Tx): SQL | undefined =>
  or(
    and(
      eq(translations.objectType, 'menu'),
      inArray(
        translations.objectId,
        tx.select({ id: menuItems.id }).from(menuItems).where(live(menuItems)),
      ),
    ),
    and(
      eq(translations.objectType, 'tag'),
      inArray(translations.objectId, tx.select({ id: tags.id }).from(tags).where(live(tags))),
    ),
    and(eq(translations.objectType, 'post'), inArray(translations.objectId, livePosts(tx))),
    and(eq(translations.objectType, 'page'), inArray(translations.objectId, publishedPages(tx))),
    and(
      eq(translations.objectType, 'category'),
      inArray(translations.objectId, activeCategories(tx)),
    ),
  );

/**
 * The published posts whose body, files or custom fields name `text`. Each goes through its own
 * trigram index (`db/schema/posts.ts`), so a website with many posts answers in milliseconds.
 */
const postsNaming = (tx: Tx, text: string) => {
  const pattern = containing(text);
  const published = and(eq(posts.status, 'published'), notTrashed);
  const refs = postReferences(posts);
  const fields = customFieldsText(posts.customFieldsData);

  return [
    tx
      .select({ id: posts.id })
      .from(posts)
      .where(and(published, like(posts.content, pattern))),
    tx
      .select({ id: posts.id })
      .from(posts)
      .where(and(published, namesFiles(refs), like(refs, pattern))),
    tx
      .select({ id: posts.id })
      .from(posts)
      .where(and(published, hasCustomFields(posts.customFieldsData), like(fields, pattern))),
  ] as const;
};

/** The shown translations whose content or custom fields name `text`, through their indexes. */
const translationsNaming = (tx: Tx, text: string) => {
  const pattern = containing(text);
  const refs = translationReferences(translations);
  const fields = customFieldsText(translations.customFieldsData);

  return [
    tx
      .select({ id: translations.id })
      .from(translations)
      .where(and(namesFiles(refs), like(refs, pattern), shownTranslation(tx))),
    tx
      .select({ id: translations.id })
      .from(translations)
      .where(
        and(
          hasCustomFields(translations.customFieldsData),
          like(fields, pattern),
          shownTranslation(tx),
        ),
      ),
  ] as const;
};

/** Whether a website's settings or anything published names `text`. */
const isNamed = async (tx: Tx, text: string) => {
  const found = await unionAll(
    tx.select({ id: websites.id }).from(websites).where(mentions(websites, text)),
    ...postsNaming(tx, text),
    tx
      .select({ id: pages.id })
      .from(pages)
      .where(and(eq(pages.status, 'published'), live(pages), mentions(pages, text))),
    tx
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.status, 'active'), live(categories), mentions(categories, text))),
    tx
      .select({ id: menuItems.id })
      .from(menuItems)
      .where(and(live(menuItems), mentions(menuItems, text))),
    tx
      .select({ id: banners.id })
      .from(banners)
      .where(and(eq(banners.status, 'active'), mentions(banners, text))),
    ...translationsNaming(tx, text),
  ).limit(1);

  return found.length > 0;
};

/**
 * Which of `texts` the organisation's published content names: a published post or page, an
 * active category, a menu entry, a shown translation, or a website's settings. What a website
 * key may open without seeing a draft: a core file, a core product.
 */
export const namedInPublished = (orgId: string, texts: string[]) =>
  withOrg(orgId, async (tx) => {
    const found = await Promise.all(
      texts.map(async (text) => ({ text, named: await isNamed(tx, text) })),
    );

    return new Set(found.filter((each) => each.named).map((each) => each.text));
  });

/** Whether the post in use, in any status, or one of its translations names `text`. */
export const namedInPost = (orgId: string, postId: string, text: string) =>
  withOrg(orgId, async (tx) => {
    const found = await unionAll(
      tx
        .select({ id: posts.id })
        .from(posts)
        .where(and(eq(posts.id, postId), notTrashed, mentions(posts, text))),
      tx
        .select({ id: translations.id })
        .from(translations)
        .where(
          and(
            eq(translations.objectType, 'post'),
            eq(translations.objectId, postId),
            mentions(translations, text),
          ),
        ),
    ).limit(1);

    return found.length > 0;
  });
