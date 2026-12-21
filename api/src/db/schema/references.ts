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
 * Whether `text` names a core file (`…/files/<id>/download`): the rows a files index keeps. A
 * literal, not a parameter, so the planner matches it to the index's condition. Under row-level
 * security Postgres can't search an expression index (its functions are not LEAKPROOF); it reads
 * the partial index whole instead, which stays fast because few rows name a file. So the condition
 * is one plain `like`, never an `or`, which it can't match to the index.
 */
export const namesFiles = (text: SQL): SQL => sql`${text} like '%/files/%/download%'`;
