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

/** A row read in a language (`inLanguage`): whether it has that language. */
export const Translated = { translated: z.boolean() };

/** A post or page in a list (`withEditors`): the member editing it now, if any. */
export const EditingBy = { editingBy: z.string().nullable() };

/** What reading one object in a language adds: the language and the object's translations. */
export const InLanguage = { language: z.string(), translations: z.array(Translation) };
