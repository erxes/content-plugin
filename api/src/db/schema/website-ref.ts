import { foreignKey, type PgColumn } from 'drizzle-orm/pg-core';
import { websites } from './websites.ts';

/**
 * The foreign key from a row to its website, on (org_id, website_id): a row
 * can't point at another organisation's website, even though foreign key
 * checks don't see row-level security. Deleting the website deletes the row.
 */
export const websiteRef = (name: string, t: { orgId: PgColumn; websiteId: PgColumn }) =>
  foreignKey({
    name,
    columns: [t.orgId, t.websiteId],
    foreignColumns: [websites.orgId, websites.id],
  }).onDelete('cascade');
