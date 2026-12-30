import { inArray } from 'drizzle-orm';
import { unionAll } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { bannerPlacements } from '#/db/schema/banners.ts';
import { fileFolders } from '#/db/schema/files.ts';
import { fieldGroups, menuItems, pages } from '#/db/schema/pages.ts';
import { categories, posts, postTypes, tags } from '#/db/schema/posts.ts';

/** The fields whose values are ids of the website's own records. */
const REFERENCES = new Set([
  'categoryIds',
  'folderId',
  'parentId',
  'placementIds',
  'tagIds',
  'targetIds',
  'type',
  'typeIds',
]);

/** The ids a value holds: a list's, a single one, or none for an empty field. */
const ReferenceIds = z.union([
  z.array(z.string()),
  z.string().transform((id) => [id]),
  z.null().transform(() => []),
]);

interface Change {
  field: string | null;
  before: unknown;
  after: unknown;
}

/** The names of the records the changes' values point at, by id; one deleted forever has none. */
export const namesIn = async (tx: Tx, changes: Change[]): Promise<Record<string, string>> => {
  const ids = [
    ...new Set(
      changes
        .filter(({ field }) => field !== null && REFERENCES.has(field))
        .flatMap(({ before, after }) => [
          ...ReferenceIds.parse(before),
          ...ReferenceIds.parse(after),
        ]),
    ),
  ];

  if (!ids.length) return {};

  const rows = await unionAll(
    tx
      .select({ id: categories.id, name: categories.name })
      .from(categories)
      .where(inArray(categories.id, ids)),
    tx.select({ id: tags.id, name: tags.name }).from(tags).where(inArray(tags.id, ids)),
    tx.select({ id: pages.id, name: pages.name }).from(pages).where(inArray(pages.id, ids)),
    tx.select({ id: posts.id, name: posts.title }).from(posts).where(inArray(posts.id, ids)),
    tx
      .select({ id: postTypes.id, name: postTypes.label })
      .from(postTypes)
      .where(inArray(postTypes.id, ids)),
    tx
      .select({ id: menuItems.id, name: menuItems.label })
      .from(menuItems)
      .where(inArray(menuItems.id, ids)),
    tx
      .select({ id: fieldGroups.id, name: fieldGroups.label })
      .from(fieldGroups)
      .where(inArray(fieldGroups.id, ids)),
    tx
      .select({ id: bannerPlacements.id, name: bannerPlacements.name })
      .from(bannerPlacements)
      .where(inArray(bannerPlacements.id, ids)),
    tx
      .select({ id: fileFolders.id, name: fileFolders.name })
      .from(fileFolders)
      .where(inArray(fileFolders.id, ids)),
  );

  return Object.fromEntries(rows.map(({ id, name }) => [id, name]));
};
