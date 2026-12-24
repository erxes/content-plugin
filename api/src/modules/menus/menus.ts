import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { and, asc, eq, ilike, or } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { menuItems } from '#/db/schema/pages.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite, readingLanguage, workingLanguage } from '../access.ts';
import { Id, Language } from '../inputs.ts';
import { InLanguage, Removed, Translated } from '../outputs.ts';
import { inLanguage, inLanguageOne, translationsOf } from '../translations/fields.ts';
import { live } from '../trash/live.ts';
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
const MENU_FIELDS = {
  'subject.label': { type: 'text', expr: menuItems.label },
  'subject.kind': { type: 'select', expr: menuItems.kind },
  'subject.linkType': { type: 'select', expr: menuItems.linkType },
  'subject.url': { type: 'text', expr: menuItems.url },
  'subject.openInNewTab': { type: 'boolean', expr: menuItems.openInNewTab },
} satisfies FilterFields;

/** A website's menu entries in order; `search` matches the label and the typed address. */
const list = reads(PERMISSIONS.view)
  .route({
    summary:
      "Lists a website's menu entries in order, by menu `kind`, search on the label and address, or filter",
  })
  .input(
    z.object({
      websiteId: Id,
      kind: z.string().trim().max(100).optional(),
      language: Language.optional(),
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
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
          live(menuItems),
          input.kind ? eq(menuItems.kind, input.kind) : undefined,
          pattern ? or(ilike(menuItems.label, pattern), ilike(menuItems.url, pattern)) : undefined,
          compileFilter(MENU_FIELDS, input.filter, { me: member.userId }),
        ),
      )
      .orderBy(asc(menuItems.order), asc(menuItems.createdAt));

    return withLinks(
      tx,
      website,
      await inLanguage(tx, 'menu', rows, language, website.language),
      language,
    );
  });

const get = reads(PERMISSIONS.view)
  .route({ summary: 'Returns one menu entry in a language, with its translations' })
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
      language,
    );

    return { item, language, translations: await translationsOf(tx, 'menu', found.id) };
  });

const create = writes(PERMISSIONS.manage)
  .route({
    summary:
      'Adds a menu entry to a menu `kind`, linking to a web address or to a page, post, category or tag by id, slug or address',
  })
  .input(NewMenuItem.extend({ websiteId: Id }))
  .output(MenuItem)
  .handler(async ({ input: { websiteId, ...fields }, context: { tx, member } }) =>
    createMenuItem(tx, await openWebsite(tx, member, websiteId, { lock: true }), fields, member),
  );

const update = writes(PERMISSIONS.manage)
  .route({ summary: "Changes a menu entry's label, link, parent or order in a language" })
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
      member,
    );
  });

const remove = writes(PERMISSIONS.manage)
  .route({
    summary:
      'Moves a menu entry and the entries under it to the Trash, where they can be restored together for 30 days',
  })
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    const existing = await openMenuItem(tx, input.id);
    const website = await openWebsite(tx, member, existing.websiteId);

    return removeMenuItem(tx, website, existing, member);
  });

export const menuProcedures = { list, get, create, update, remove };
