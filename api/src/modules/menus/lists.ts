import { ORPCError } from '@orpc/server';
import { and, asc, count, eq, inArray, max } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { uniqueViolation, type Tx } from '#/db/client.ts';
import { MENU_CODE_INDEX, menuItems, menus } from '#/db/schema/pages.ts';
import { translations } from '#/db/schema/translations.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite } from '../access.ts';
import { changedFields, trackFields } from '../activity.ts';
import { Id, Name } from '../inputs.ts';
import { columnsOf, Removed } from '../outputs.ts';
import { createSlug } from '../slugs.ts';
import { live } from '../trash/live.ts';
import { publishStructureChanged } from '../websites/activity.ts';

const columns = columnsOf(menus);

/** A menu with how many entries it has, out of the Trash. */
const Menu = createSelectSchema(menus).omit({ orgId: true }).extend({ entries: z.number() });

/** What websites ask for the menu's entries by, as `GET /menus?kind=main`. */
const Code = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9_-]+$/u, 'Small letters, digits, - and _ only');

const errors = {
  MENU_CODE_TAKEN: { status: 409, message: 'Another menu on this website has this code' },
};

const codeTaken =
  (thrown: () => Error) =>
  (error: unknown): never => {
    if (uniqueViolation(error) === MENU_CODE_INDEX) throw thrown();

    throw error;
  };

/** Each menu's entries out of the Trash, by code. */
const entriesOf = async (tx: Tx, websiteId: string) => {
  const rows = await tx
    .select({ code: menuItems.kind, total: count() })
    .from(menuItems)
    .where(and(eq(menuItems.websiteId, websiteId), live(menuItems)))
    .groupBy(menuItems.kind);

  return new Map(rows.map((row) => [row.code, row.total]));
};

const openMenu = async (tx: Tx, id: string) => {
  const [menu] = await tx.select(columns).from(menus).where(eq(menus.id, id));

  if (!menu) throw new ORPCError('NOT_FOUND', { message: 'No such menu' });

  return menu;
};

const list = reads(PERMISSIONS.view)
  .route({ summary: "Lists a website's menus in order, each with its number of entries" })
  .input(z.object({ websiteId: Id }))
  .output(z.array(Menu))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const entries = await entriesOf(tx, website.id);

    const rows = await tx
      .select(columns)
      .from(menus)
      .where(eq(menus.websiteId, website.id))
      .orderBy(asc(menus.order), asc(menus.createdAt));

    return rows.map((menu) => ({ ...menu, entries: entries.get(menu.code) ?? 0 }));
  });

const get = reads(PERMISSIONS.view)
  .route({ summary: 'Returns one menu with its number of entries' })
  .input(z.object({ id: Id }))
  .output(Menu)
  .handler(async ({ input, context: { tx, member } }) => {
    const menu = await openMenu(tx, input.id);
    const website = await openWebsite(tx, member, menu.websiteId);

    return { ...menu, entries: (await entriesOf(tx, website.id)).get(menu.code) ?? 0 };
  });

/** A new menu goes last; its code follows its name unless given. */
const create = writes(PERMISSIONS.manage)
  .route({ summary: 'Adds a menu to a website; 409 when the website has its code already' })
  .errors(errors)
  .input(z.object({ websiteId: Id, name: Name, code: Code.optional() }))
  .output(Menu)
  .handler(async ({ input, context: { tx, member }, errors: e }) => {
    const website = await openWebsite(tx, member, input.websiteId, { lock: true });

    const [last] = await tx
      .select({ order: max(menus.order) })
      .from(menus)
      .where(eq(menus.websiteId, website.id));

    const [menu] = await tx
      .insert(menus)
      .values({
        orgId: website.orgId,
        websiteId: website.id,
        name: input.name,
        code: input.code ?? (createSlug(input.name) || 'menu'),
        order: (last?.order ?? 0) + 1,
      })
      .returning(columns)
      .catch(codeTaken(() => e.MENU_CODE_TAKEN()));

    if (!menu) throw new ORPCError('INTERNAL_SERVER_ERROR');

    await publishStructureChanged(tx, member, website, [
      { objectType: 'menuList', objectId: menu.id, objectName: menu.name, action: 'created' },
    ]);

    return { ...menu, entries: 0 };
  });

/** The fields the activity log keeps the changes of. */
const TRACKED = trackFields<'name' | 'code'>(['name', 'code']);

/** Renames a menu; a new code moves its entries with it, and websites then ask by that code. */
const update = writes(PERMISSIONS.manage)
  .route({ summary: "Changes a menu's name or code; its entries follow a new code" })
  .errors(errors)
  .input(z.object({ id: Id, name: Name.optional(), code: Code.optional() }))
  .output(Menu)
  .handler(async ({ input: { id, ...fields }, context: { tx, member }, errors: e }) => {
    const existing = await openMenu(tx, id);
    const website = await openWebsite(tx, member, existing.websiteId, { lock: true });

    const [menu] = await tx
      .update(menus)
      .set(fields)
      .where(eq(menus.id, id))
      .returning(columns)
      .catch(codeTaken(() => e.MENU_CODE_TAKEN()));

    if (!menu) throw new ORPCError('NOT_FOUND', { message: 'No such menu' });

    await publishStructureChanged(tx, member, website, [
      {
        objectType: 'menuList',
        objectId: menu.id,
        objectName: menu.name,
        action: 'changed',
        edit: { changes: changedFields(existing, menu, TRACKED), translated: [] },
      },
    ]);

    return { ...menu, entries: (await entriesOf(tx, website.id)).get(menu.code) ?? 0 };
  });

/** Deletes a menu for good, with its entries (in the Trash too) and their translations. */
const remove = writes(PERMISSIONS.manage)
  .route({ summary: 'Deletes a menu for good, with its entries and their translations' })
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    const existing = await openMenu(tx, input.id);
    const website = await openWebsite(tx, member, existing.websiteId, { lock: true });

    const entries = tx
      .select({ id: menuItems.id })
      .from(menuItems)
      .where(and(eq(menuItems.websiteId, website.id), eq(menuItems.kind, existing.code)));

    await tx
      .delete(translations)
      .where(and(eq(translations.objectType, 'menu'), inArray(translations.objectId, entries)));
    await tx.delete(menus).where(eq(menus.id, existing.id));
    await publishStructureChanged(tx, member, website, [
      {
        objectType: 'menuList',
        objectId: existing.id,
        objectName: existing.name,
        action: 'deleted',
      },
    ]);

    return { id: existing.id };
  });

export const menuListProcedures = { list, get, create, update, remove };
