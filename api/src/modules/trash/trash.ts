import { escapeLike } from '@erxes/plugin-sdk/filter';
import { and, count, desc, eq, ilike } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { posts } from '#/db/schema/posts.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite } from '../access.ts';
import { visibleOn } from '../post-scope.ts';
import { BatchIds, Id, Paging } from '../inputs.ts';
import { inTrash } from '../posts/query.ts';
import {
  destroyRows,
  KINDS,
  listed,
  openTrashed,
  publishRestored,
  recordPagesRestored,
  restoreRows,
  TrashKind,
} from './kinds.ts';
import { isTrashed } from './live.ts';

// The Trash of pages, categories, tags and menu entries. Posts have theirs in `posts`
// (`posts.list` with `trashed`, `posts.restore`, `posts.purge`); `trash.count` counts both.

const TrashItem = z.object({
  id: z.string(),
  /** A page's, category's or tag's name, or a menu entry's label. */
  name: z.string(),
  deletedAt: z.date(),
  deletedBy: z.string().nullable(),
});

const list = reads(PERMISSIONS.manage)
  .route({
    summary:
      "Lists a website's pages, categories, tags or menu entries in the Trash, last deleted first, by search on the name",
  })
  .input(
    Paging.extend({
      websiteId: Id,
      kind: TrashKind,
      search: z.string().trim().max(200).optional(),
    }),
  )
  .output(z.object({ items: z.array(TrashItem), totalCount: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const { table, name } = KINDS[input.kind];

    const where = and(
      eq(table.websiteId, website.id),
      isTrashed(table),
      listed(input.kind),
      input.search ? ilike(name, `%${escapeLike(input.search)}%`) : undefined,
    );

    const [rows, [total]] = await Promise.all([
      tx
        .select({ id: table.id, name, deletedAt: table.deletedAt, deletedBy: table.deletedBy })
        .from(table)
        .where(where)
        .orderBy(desc(table.deletedAt), desc(table.id))
        .limit(input.perPage)
        .offset((input.page - 1) * input.perPage),
      tx.select({ value: count() }).from(table).where(where),
    ]);

    return {
      items: rows.flatMap(({ deletedAt, ...row }) => (deletedAt ? [{ ...row, deletedAt }] : [])),
      totalCount: total?.value ?? 0,
    };
  });

const countOf = async (tx: Tx, websiteId: string, kind: TrashKind) => {
  const { table } = KINDS[kind];

  const [total] = await tx
    .select({ value: count() })
    .from(table)
    .where(and(eq(table.websiteId, websiteId), isTrashed(table), listed(kind)));

  return total?.value ?? 0;
};

/** The posts count as the Trash's post list shows them: a writer's own only. */
const countTrash = reads(PERMISSIONS.view)
  .route({
    summary:
      "Counts a website's posts, pages, categories, tags and menu entries in the Trash, posts as the member may see them",
  })
  .input(z.object({ websiteId: Id }))
  .output(
    z.object({
      post: z.number(),
      page: z.number(),
      category: z.number(),
      tag: z.number(),
      menuItem: z.number(),
    }),
  )
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);

    const [[postTotal], page, category, tag, menuItem] = await Promise.all([
      tx
        .select({ value: count() })
        .from(posts)
        .where(
          and(eq(posts.websiteId, website.id), inTrash, await visibleOn(tx, member, website.id)),
        ),
      countOf(tx, website.id, 'page'),
      countOf(tx, website.id, 'category'),
      countOf(tx, website.id, 'tag'),
      countOf(tx, website.id, 'menuItem'),
    ]);

    return { post: postTotal?.value ?? 0, page, category, tag, menuItem };
  });

const Batch = z.object({ kind: TrashKind, ids: BatchIds });

/** A restored category does not get its posts back: deleting it already moved them. */
const restore = writes(PERMISSIONS.manage)
  .route({
    summary:
      "Restores up to 500 pages, categories, tags or menu entries from the Trash, all or none; one whose parent is gone goes to the top level, and a menu entry brings back those deleted with it. A category's posts stay where its deletion put them",
  })
  .input(Batch)
  .output(z.object({ ids: z.array(z.string()) }))
  .handler(async ({ input: { kind, ids }, context: { tx, member } }) => {
    const asked = await openTrashed(tx, member, kind, ids);
    const restored = await restoreRows(tx, kind, asked);

    if (kind === 'page') await recordPagesRestored(tx, member, asked);
    else await publishRestored(tx, member, kind, asked);

    return { ids: restored };
  });

const purge = writes(PERMISSIONS.manage)
  .route({
    summary:
      'Deletes up to 500 pages, categories, tags or menu entries in the Trash forever, with their translations, all or none',
  })
  .input(Batch)
  .output(z.object({ deletedCount: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const ids = await openTrashed(tx, member, input.kind, input.ids);

    await destroyRows(tx, member, input.kind, ids);

    return { deletedCount: ids.length };
  });

export const trashProcedures = { list, count: countTrash, restore, purge };
