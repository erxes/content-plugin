import { type Column, type SQL, sql } from 'drizzle-orm';

/**
 * Columns as one text, for `like` through a trigram index. Postgres uses an expression index only
 * for the same expression, so the schema's indexes and the queries both build it here.
 */
export const joinedText = (columns: Column[]): SQL =>
  sql`(${sql.join(
    columns.map((column) => sql`coalesce(${column}::text, '')`),
    sql` || ' ' || `,
  )})`;

/**
 * Whether `text` names a core file (`…/files/<id>/download`): the rows a files index keeps. Few
 * rows do, so the index stays small. A literal, not a parameter, so the planner matches it to the
 * index's condition. One condition, never an `or`: under row-level security Postgres can match a
 * plain condition to a partial index, not an `or` of two.
 */
export const namesFiles = (text: SQL): SQL => sql`${text} like '%/files/%/download%'`;

/** Custom fields as text, where products are named: `"<product id>"`. */
export const customFieldsText = (customFieldsData: Column): SQL => sql`(${customFieldsData}::text)`;

/** Whether a row has custom fields: the rows a custom fields index keeps. */
export const hasCustomFields = (customFieldsData: Column): SQL =>
  sql`${customFieldsData} <> '[]'::jsonb`;
