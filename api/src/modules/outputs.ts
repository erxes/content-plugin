import { getTableColumns, type Table } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { translations } from '#/db/schema/translations.ts';

/** Outputs several modules share. Each table's row schema lives next to its procedures. */

/** A table's columns without `org_id`: row-level security already names the organisation. */
export const columnsOf = <T extends Table>(table: T) => {
  const { orgId: _orgId, ...columns } = getTableColumns(table);

  return columns;
};

export const translationColumns = columnsOf(translations);

export const Translation = createSelectSchema(translations).omit({ orgId: true });

/** What a delete answers: the id it removed. */
export const Removed = z.object({ id: z.string() });

/** Languages a website may have, so translations per object stay at most this many. */
export const LANGUAGES_MAX = 50;

/** A row read in a language (`inLanguage`): whether it has that language. */
export const Translated = { translated: z.boolean() };

/** What reading one object in a language adds: the language and the object's translations. */
export const InLanguage = {
  language: z.string(),
  translations: z.array(Translation).max(LANGUAGES_MAX),
};
