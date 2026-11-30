import { ORPCError } from '@orpc/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { type Tx, uniqueViolation } from '#/db/client.ts';
import { PAGE_SLUG_INDEX, pages } from '#/db/schema/pages.ts';
import { writes } from '#/orpc.ts';
import { openWebsite, type Website } from '../access.ts';
import { Id, Imported } from '../inputs.ts';
import { checkParent } from '../parents.ts';
import { saveTranslations } from '../translations/fields.ts';
import { NewPage, Page, pageColumns } from './pages.ts';

const ImportedPage = NewPage.omit({ slug: true }).extend({
  ...Imported,
  /** Who made it, as a core member id, when they are a member here. */
  createdBy: Id.nullable().default(null),
});

type ImportedPage = z.output<typeof ImportedPage>;

/** Writes the page on the locked website; a slug the website has already is refused, not suffixed. */
const insertPage = async (
  tx: Tx,
  website: Website,
  { websiteId: _website, translations, ...fields }: ImportedPage,
) => {
  if (fields.parentId) await checkParent(tx, pages, website.id, fields.parentId);

  const [page] = await tx
    .insert(pages)
    .values({
      ...fields,
      orgId: website.orgId,
      websiteId: website.id,
      updatedAt: fields.updatedAt ?? fields.createdAt,
    })
    .onConflictDoNothing({ target: pages.id })
    .returning(pageColumns)
    .catch((error: unknown) => {
      if (uniqueViolation(error) === PAGE_SLUG_INDEX)
        throw new ORPCError('CONFLICT', { message: 'Another page on this website has this slug' });

      throw error;
    });

  // Another organisation's page has the id: row-level security hid it from the lookup.
  if (!page) throw new ORPCError('CONFLICT', { message: 'A page with this id exists already' });

  await saveTranslations(
    tx,
    { orgId: website.orgId, websiteId: website.id, objectType: 'page', objectId: page.id },
    translations ?? [],
    website.language,
  );

  return page;
};

/** Writes a page from an old site as it stood: its id, dates, exact slug and maker. Nothing is announced. */
const importPage = writes(PERMISSIONS.import)
  .route({
    summary:
      'Imports a page from an old site with its id, dates and exact slug, sending nothing; importing it again returns the first copy',
  })
  .input(ImportedPage)
  .output(Page.extend({ created: z.boolean() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId, { lock: true });
    const [same] = await tx.select(pageColumns).from(pages).where(eq(pages.id, input.id));

    if (same) return { ...same, created: false };

    return { ...(await insertPage(tx, website, input)), created: true };
  });

export const pageImportProcedures = { import: importPage };
