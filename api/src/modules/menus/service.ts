import { ORPCError } from '@orpc/server';
import { and, eq, inArray, max, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { MENU_LINK_TYPES } from '#/db/enums.ts';
import { menuItems } from '#/db/schema/pages.ts';
import type { Website } from '../access.ts';
import type { Actor } from '../activity.ts';
import { Id, Name } from '../inputs.ts';
import { columnsOf } from '../outputs.ts';
import { createSlug } from '../slugs.ts';
import { live } from '../trash/live.ts';
import {
  saveTranslations,
  splitChange,
  TranslationInput,
  upsertTranslation,
} from '../translations/fields.ts';
import { publishStructureChanged } from '../websites/activity.ts';
import { Linked, resolveTarget, withLink } from './links.ts';

const columns = columnsOf(menuItems);

export const menuColumns = columns;

/** An entry with `linked`, the target it links to (`withLinks`). */
export const MenuItem = createSelectSchema(menuItems)
  .omit({ orgId: true })
  .extend({ linked: Linked.nullable() });

export const MenuFields = z.object({
  label: Name.optional(),
  kind: z.string().trim().min(1).max(100).optional(),
  linkType: z.enum(MENU_LINK_TYPES).optional(),
  /** The page, post, category or tag: its id, slug or address. */
  target: z.string().trim().max(500).nullable().optional(),
  url: z.string().trim().max(2000).optional(),
  icon: z.string().trim().max(200).optional(),
  parentId: Id.nullable().optional(),
  order: z.number().int().optional(),
  openInNewTab: z.boolean().optional(),
  translations: z.array(TranslationInput).max(50).optional(),
});

type MenuFields = z.infer<typeof MenuFields>;

export const NewMenuItem = MenuFields.extend({
  label: Name,
  kind: z.string().trim().min(1).max(100),
});

/**
 * Columns from the input: a link keeps its target's id; a plain link without
 * an address gets one from its label.
 */
const linkColumns = async (
  tx: Tx,
  website: Website,
  { target, translations: _translations, ...fields }: MenuFields,
  current?: { linkType: (typeof MENU_LINK_TYPES)[number]; label: string },
) => {
  const linkType = fields.linkType ?? current?.linkType ?? 'url';

  if (fields.parentId) {
    const [parent] = await tx
      .select({ id: menuItems.id })
      .from(menuItems)
      .where(
        and(
          eq(menuItems.id, fields.parentId),
          eq(menuItems.websiteId, website.id),
          live(menuItems),
        ),
      );

    if (!parent) {
      throw new ORPCError('BAD_REQUEST', { message: 'The parent entry is not on this website' });
    }
  }

  if (linkType === 'url') {
    const label = fields.label ?? current?.label ?? '';

    const url =
      fields.url === undefined && current ? undefined : fields.url || `/${createSlug(label)}`;

    return { ...fields, linkType, targetId: null, ...(url === undefined ? {} : { url }) };
  }

  if (target === undefined && current?.linkType === linkType) return { ...fields, linkType };

  if (!target) throw new ORPCError('BAD_REQUEST', { message: `Choose the ${linkType} to link to` });

  return {
    ...fields,
    linkType,
    targetId: await resolveTarget(tx, website.id, linkType, target),
    url: '',
  };
};

export const openMenuItem = async (tx: Tx, id: string) => {
  const [item] = await tx
    .select(columns)
    .from(menuItems)
    .where(and(eq(menuItems.id, id), live(menuItems)));

  if (!item) throw new ORPCError('NOT_FOUND', { message: 'No such menu entry' });

  return item;
};

/** Creates an entry on a locked website; it goes last unless it says where. */
export const createMenuItem = async (
  tx: Tx,
  website: Website,
  fields: z.infer<typeof NewMenuItem>,
  actor: Actor,
) => {
  const [last] = await tx
    .select({ order: max(menuItems.order) })
    .from(menuItems)
    .where(eq(menuItems.websiteId, website.id));

  const [item] = await tx
    .insert(menuItems)
    .values({
      ...(await linkColumns(tx, website, fields)),
      label: fields.label,
      kind: fields.kind,
      order: fields.order ?? (last?.order ?? 0) + 1,
      orgId: website.orgId,
      websiteId: website.id,
    })
    .returning(columns);

  if (!item) throw new ORPCError('INTERNAL_SERVER_ERROR');

  await saveTranslations(
    tx,
    { orgId: website.orgId, websiteId: website.id, objectType: 'menu', objectId: item.id },
    fields.translations ?? [],
    website.language,
  );
  await publishStructureChanged(tx, actor, website, [
    { objectType: 'menu', objectId: item.id, objectName: item.label, action: 'created' },
  ]);

  return withLink(tx, website, item);
};

/** Changes an entry in `language`: its label goes to that translation outside the default language. */
export const updateMenuItem = async (
  tx: Tx,
  website: Website,
  existing: Awaited<ReturnType<typeof openMenuItem>>,
  { translations, ...fields }: MenuFields,
  language: string,
  actor: Actor,
) => {
  const target = {
    orgId: website.orgId,
    websiteId: website.id,
    objectType: 'menu' as const,
    objectId: existing.id,
  };

  const { base, translated } = splitChange('menu', fields, language, website.language);

  if (base.parentId === existing.id) {
    throw new ORPCError('BAD_REQUEST', { message: 'An entry cannot sit under itself' });
  }

  if (translated) await upsertTranslation(tx, target, { language, ...translated });

  const [item] = await tx
    .update(menuItems)
    .set(await linkColumns(tx, website, base, existing))
    .where(eq(menuItems.id, existing.id))
    .returning(columns);

  if (!item) throw new ORPCError('NOT_FOUND', { message: 'No such menu entry' });

  await saveTranslations(
    tx,
    target,
    (translations ?? []).filter((t) => t.language !== language),
    website.language,
  );
  await publishStructureChanged(tx, actor, website, [
    { objectType: 'menu', objectId: item.id, objectName: item.label, action: 'changed' },
  ]);

  return withLink(tx, website, item);
};

/**
 * Moves the entry and the entries under it to the Trash at one time, which brings them back
 * together. `actor` is the member, or null for the website's server.
 */
export const removeMenuItem = async (
  tx: Tx,
  website: Website,
  existing: Awaited<ReturnType<typeof openMenuItem>>,
  actor: Actor,
) => {
  const { id } = existing;

  const { rows } = await tx.execute<{ id: string }>(sql`
    with recursive below as (
      select id from ${menuItems} where id = ${id}
      union all
      select m.id from ${menuItems} m join below on m.parent_id = below.id
        where m.deleted_at is null
    )
    select id from below`);

  await tx
    .update(menuItems)
    .set({ deletedAt: new Date(), deletedBy: actor?.userId ?? null })
    .where(
      inArray(
        menuItems.id,
        rows.map((row) => row.id),
      ),
    );
  await publishStructureChanged(tx, actor, website, [
    { objectType: 'menu', objectId: id, objectName: existing.label, action: 'deleted' },
  ]);

  return { id };
};
