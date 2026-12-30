import { ORPCError } from '@orpc/server';
import type { PluginMember } from '@erxes/plugin-sdk';
import { and, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { inOrder } from '#/sequence.ts';
import { menuItems, pages } from '#/db/schema/pages.ts';
import { categories, tags } from '#/db/schema/posts.ts';
import { openWebsite } from '../access.ts';
import type { Actor } from '../activity.ts';
import { recordActivity } from '../activity-log/record.ts';
import { removeLocks } from '../locks/editors.ts';
import { removeTranslations } from '../translations/fields.ts';
import { removeFormerSlugs } from '../slugs.ts';
import { publishStructureChanged } from '../websites/activity.ts';
import { isTrashed } from './live.ts';

/** What the Trash keeps besides posts, which have their own procedures. */
export const TrashKind = z.enum(['page', 'category', 'tag', 'menuItem']);

export type TrashKind = z.infer<typeof TrashKind>;

/** Each kind's table, the name it shows in the Trash, and what to call one in a message. */
export const KINDS = {
  page: { table: pages, name: pages.name, noun: 'page', translatable: 'page' },
  category: {
    table: categories,
    name: categories.name,
    noun: 'category',
    translatable: 'category',
  },
  tag: { table: tags, name: tags.name, noun: 'tag', translatable: 'tag' },
  menuItem: { table: menuItems, name: menuItems.label, noun: 'menu entry', translatable: 'menu' },
} as const;

/**
 * The rows the Trash lists: a menu entry trashed with the one above it (the same `deletedAt`)
 * comes and goes with that one, so only the top one shows.
 */
export const listed = (kind: TrashKind) =>
  kind === 'menuItem'
    ? sql`not exists (select 1 from ${menuItems} above
        where above.id = ${menuItems.parentId} and above.deleted_at = ${menuItems.deletedAt})`
    : undefined;

/** The trashed rows with these ids, on websites the member may open; all of them or an error. */
export const openTrashed = async (
  tx: Tx,
  member: PluginMember,
  kind: TrashKind,
  input: string[],
) => {
  const { table, noun } = KINDS[kind];
  const ids = [...new Set(input)];

  const found = await tx
    .select({ id: table.id, websiteId: table.websiteId })
    .from(table)
    .where(and(inArray(table.id, ids), isTrashed(table)));

  if (found.length !== ids.length) {
    throw new ORPCError('NOT_FOUND', { message: `No such ${noun} in the Trash` });
  }

  await Promise.all(
    [...new Set(found.map((row) => row.websiteId))].map((websiteId) =>
      openWebsite(tx, member, websiteId),
    ),
  );

  return ids;
};

/** The menu entries trashed with these ones: under them, at the same time, at any depth. */
const trashedWith = async (tx: Tx, ids: string[]) => {
  const { rows } = await tx.execute<{ id: string }>(sql`
    with recursive below as (
      select id, deleted_at from ${menuItems} where id = any(${sql.param(ids)}::text[])
      union
      select m.id, m.deleted_at from ${menuItems} m
        join below on m.parent_id = below.id and m.deleted_at = below.deleted_at
    )
    select id from below`);

  return rows.map((row) => row.id);
};

/** Back from the Trash; a row whose parent is gone or still in the Trash moves to the top level. */
export const restoreRows = async (tx: Tx, kind: TrashKind, asked: string[]) => {
  const { table } = KINDS[kind];
  const ids = kind === 'menuItem' ? await trashedWith(tx, asked) : asked;

  await tx.update(table).set({ deletedAt: null, deletedBy: null }).where(inArray(table.id, ids));
  await tx.execute(sql`
    update ${table} t set parent_id = null
    where t.id = any(${sql.param(ids)}::text[]) and t.parent_id is not null
      and not exists (select 1 from ${table} p where p.id = t.parent_id and p.deleted_at is null)`);

  return ids;
};

/** What a website's structure events call each kind; pages have their own timeline. */
const STRUCTURE = { category: 'category', tag: 'tag', menuItem: 'menu' } as const;

/**
 * Tells each website's server what came back from the Trash, so it refreshes its menus and lists.
 * `ids` are the asked ones: a menu entry's entries under it come back with it, as they went.
 */
export const publishRestored = async (
  tx: Tx,
  member: PluginMember,
  kind: keyof typeof STRUCTURE,
  ids: string[],
) => {
  const { table, name } = KINDS[kind];

  const rows = await tx
    .select({ id: table.id, websiteId: table.websiteId, name })
    .from(table)
    .where(inArray(table.id, ids));

  await inOrder(new Set(rows.map((row) => row.websiteId)), async (websiteId) =>
    publishStructureChanged(
      tx,
      member,
      await openWebsite(tx, member, websiteId),
      rows
        .filter((row) => row.websiteId === websiteId)
        .map((row) => ({
          objectType: STRUCTURE[kind],
          objectId: row.id,
          objectName: row.name,
          action: 'restored' as const,
        })),
    ),
  );
};

/** Adds what became of the rows to the activity log. */
const recordRows = async (
  tx: Tx,
  actor: Actor,
  kind: TrashKind,
  ids: string[],
  action: 'restored' | 'deleted',
) => {
  const { table, name, translatable } = KINDS[kind];

  const rows = await tx
    .select({ websiteId: table.websiteId, objectId: table.id, objectName: name })
    .from(table)
    .where(inArray(table.id, ids));

  await recordActivity(
    tx,
    actor,
    rows.map((row) => ({ ...row, objectType: translatable, action })),
  );
};

/** Pages back from the Trash. */
export const recordPagesRestored = (tx: Tx, actor: Actor, ids: string[]) =>
  recordRows(tx, actor, 'page', ids, 'restored');

/**
 * Deletes the rows forever with their translations, as the member or core's job did; a page's
 * edit locks go too, and a menu entry's entries under it.
 */
export const destroyRows = async (tx: Tx, actor: Actor, kind: TrashKind, ids: string[]) => {
  const { table, translatable } = KINDS[kind];

  await recordRows(tx, actor, kind, ids, 'deleted');

  if (kind === 'menuItem') {
    const { rows } = await tx.execute<{ id: string }>(sql`
      with recursive below as (
        select id from ${menuItems} where id = any(${sql.param(ids)}::text[])
        union
        select m.id from ${menuItems} m join below on m.parent_id = below.id
      )
      select id from below`);

    await removeTranslations(
      tx,
      translatable,
      rows.map((row) => row.id),
    );
  } else {
    await removeTranslations(tx, translatable, ids);
    await removeFormerSlugs(tx, kind, ids);
  }

  if (kind === 'page') await removeLocks(tx, 'page', ids);

  await tx.delete(table).where(inArray(table.id, ids));
};
