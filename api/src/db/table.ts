import { pgTableCreator } from 'drizzle-orm/pg-core';

/**
 * Every table is `content_<name>`: the plugin shares core's database, and core
 * gives its role rights on its own tables only. Name indexes and constraints
 * in full (`content_items_org_created_idx`).
 */
export const table = pgTableCreator((name) => `content_${name}`);
