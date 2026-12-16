import { isNotNull, isNull, lte, sql } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';

// Posts, pages, categories, tags and menu items go to the Trash before they are deleted for good.
// Every read but the Trash's own leaves out the rows in it, so a trashed row is gone from lists,
// counts, reports, menus and websites until a member restores it.

type Trashable = { deletedAt: PgColumn };

/** Days a row stays in the Trash before core's job deletes it forever. */
const TRASH_DAYS = 30;

/** The table's rows in use, out of the Trash. */
export const live = (table: Trashable) => isNull(table.deletedAt);

/** The table's rows in the Trash. */
export const isTrashed = (table: Trashable) => isNotNull(table.deletedAt);

/** The table's rows in the Trash for `TRASH_DAYS`, which the job deletes forever. */
export const overdue = (table: Trashable) =>
  lte(table.deletedAt, sql`now() - make_interval(days => ${TRASH_DAYS})`);
