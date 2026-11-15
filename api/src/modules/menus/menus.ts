import { and, asc, eq, ilike, or } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { menuItems } from '#/db/schema/pages.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite, readingLanguage, workingLanguage } from '../access.ts';
import { escapeLike, Id, Language } from '../inputs.ts';
import { type FilterFields, filterSql, ListFilterParam } from '../list-filter.ts';
import { InLanguage, Removed, Translated } from '../outputs.ts';
import { inLanguage, inLanguageOne, translationsOf } from '../translations/fields.ts';
import { withLink, withLinks } from './links.ts';
import {
  createMenuItem,
  menuColumns,
  MenuFields,
  MenuItem,
  NewMenuItem,
  openMenuItem,
  removeMenuItem,
  updateMenuItem,
} from './service.ts';

/** What the menus list's filter bar narrows by. */
const MENU_FIELDS: FilterFields = {
  'subject.label': { column: menuItems.label, type: 'text' },
  'subject.kind': { column: menuItems.kind, type: 'select' },
  'subject.linkType': { column: menuItems.linkType, type: 'select' },
  'subject.url': { column: menuItems.url, type: 'text' },
  'subject.openInNewTab': { column: menuItems.openInNewTab, type: 'boolean' },
};

/** A website's menu entries in order; `search` matches the label and the typed address. */
const list = reads(PERMISSIONS.view)
  .input(
    z.object({
      websiteId: Id,
      kind: z.string().trim().max(100).optional(),
      language: Language.optional(),
      search: z.string().trim().max(200).optional(),
      filter: ListFilterParam.optional(),
    }),
  )
  .output(z.array(MenuItem.extend(Translated)))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const language = readingLanguage(member, website, input.language);
    const pattern = input.search ? `%${escapeLike(input.search)}%` : undefined;
    const rows = await tx
      .select(menuColumns)
      .from(menuItems)
      .where(
        and(
          eq(menuItems.websiteId, website.id),
          input.kind ? eq(menuItems.kind, input.kind) : undefined,
          pattern ? or(ilike(menuItems.label, pattern), ilike(menuItems.url, pattern)) : undefined,
          input.filter ? filterSql(input.filter, MENU_FIELDS, member.userId) : undefined,
        ),
      )
      .orderBy(asc(menuItems.order), asc(menuItems.createdAt));

    return withLinks(tx, website, await inLanguage(tx, 'menu', rows, language, website.language));
  });

const get = reads(PERMISSIONS.view)
  .input(z.object({ id: Id, language: Language.optional() }))
  .output(z.object({ item: MenuItem.extend(Translated), ...InLanguage }))
  .handler(async ({ input, context: { tx, member } }) => {
    const found = await openMenuItem(tx, input.id);
    const website = await openWebsite(tx, member, found.websiteId);
    const language = readingLanguage(member, website, input.language);
    const item = await withLink(
      tx,
      website,
      await inLanguageOne(tx, 'menu', found, language, website.language),
    );

    return { item, language, translations: await translationsOf(tx, 'menu', found.id) };
  });

const create = writes(PERMISSIONS.manage)
  .input(NewMenuItem.extend({ websiteId: Id }))
  .output(MenuItem)
  .handler(async ({ input: { websiteId, ...fields }, context: { tx, member } }) =>
    createMenuItem(tx, await openWebsite(tx, member, websiteId, { lock: true }), fields),
  );

const update = writes(PERMISSIONS.manage)
  .input(MenuFields.extend({ id: Id, language: Language.optional() }))
  .output(MenuItem)
  .handler(async ({ input: { id, language, ...fields }, context: { tx, member } }) => {
    const existing = await openMenuItem(tx, id);
    const website = await openWebsite(tx, member, existing.websiteId, { lock: true });

    return updateMenuItem(
      tx,
      website,
      existing,
      fields,
      workingLanguage(member, website, language),
    );
  });

const remove = writes(PERMISSIONS.manage)
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    const existing = await openMenuItem(tx, input.id);

    await openWebsite(tx, member, existing.websiteId);

    return removeMenuItem(tx, input.id);
  });

export const menuProcedures = { list, get, create, update, remove };
