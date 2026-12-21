import { type Column, type SQL, sql } from 'drizzle-orm';

/**
 * Columns as one text, for `like` through a trigram index. Postgres uses an expression index only
 * for the same expression, so the schema's index and the queries both build it here.
 */
export const joinedText = (columns: Column[]): SQL =>
  sql`(${sql.join(
    columns.map((column) => sql`coalesce(${column}::text, '')`),
    sql` || ' ' || `,
  )})`;

/**
 * The rows a references index keeps: ones whose text names a core file (`…/files/<id>/download`)
 * or that have custom fields, where products are named. Few rows do, so the index stays small and
 * cheap to build. A literal, not a parameter, so the planner matches it to the index's.
 */
export const namesFilesOrFields = (text: SQL, customFieldsData: Column): SQL =>
  sql`(${text} like '%/files/%/download%' or ${customFieldsData} <> '[]'::jsonb)`;
