import { sql } from 'drizzle-orm';
import { boolean, check, foreignKey, jsonb, text, uniqueIndex } from 'drizzle-orm/pg-core';
import { createdAt, emptyTextArray, id, orgId, updatedAt } from '../columns.ts';
import { ACCESS_POLICIES, KEY_ACCESS, POST_STATUSES, POST_URL_FIELDS } from '../enums.ts';
import { table } from '../table.ts';
import type { Attachment } from './shapes.ts';

/**
 * A website whose content this plugin manages. Every post, page, menu and
 * category belongs to one. `language` is the default: base rows hold its
 * content and `content_translations` holds the others in `languages`.
 */
export const websites = table(
  'websites',
  {
    id: id(),
    orgId: orgId(),
    name: text().notNull(),
    description: text().notNull().default(''),
    domain: text().notNull().default(''),
    publicUrl: text().notNull().default(''),
    metaTitle: text().notNull().default(''),
    metaDescription: text().notNull().default(''),
    metaKeywords: text().array().notNull().default(emptyTextArray),
    metaImage: jsonb().$type<Attachment>(),
    siteLogo: jsonb().$type<Attachment>(),
    favicon: jsonb().$type<Attachment>(),
    googleTrackingId: text().notNull().default(''),
    googleTagManagerId: text().notNull().default(''),
    customScripts: text().array().notNull().default(emptyTextArray),
    defaultPostStatus: text({ enum: POST_STATUSES }).notNull().default('draft'),
    allowComments: boolean().notNull().default(false),
    language: text().notNull().default('en'),
    /** Every language the website offers, the default included. */
    languages: text()
      .array()
      .notNull()
      .default(sql`'{en}'::text[]`),
    postUrlField: text({ enum: POST_URL_FIELDS }).notNull().default('id'),
    postUrlPrefix: text().notNull().default('/posts'),
    accessPolicy: text({ enum: ACCESS_POLICIES }).notNull().default('open'),
    /** Who may open the website when `accessPolicy` is `assigned`. */
    memberIds: text().array().notNull().default(emptyTextArray),
    /** Where the website's pages run (`https://host[:port]`): customers sign in from these only. */
    origins: text().array().notNull().default(emptyTextArray),
    /** The website's id in core (`websites.save`), which sign-in calls and customer tokens name. */
    coreWebsiteId: text(),
    createdBy: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // Child tables reference (org_id, id), so a row can never point at another organisation's website.
    uniqueIndex('content_websites_org_id_key').on(t.orgId, t.id),
    uniqueIndex('content_websites_core_website_id_key').on(t.orgId, t.coreWebsiteId),
    check('content_websites_language_check', sql`${t.language} = any(${t.languages})`),
  ],
);

/**
 * A website's API key: only its hash, and the website it opens. The key names
 * its organisation (`ck_<org id>_<secret>`), so it is looked up under
 * row-level security like every other table.
 */
export const websiteKeys = table(
  'website_keys',
  {
    keyHash: text().primaryKey(),
    orgId: orgId(),
    websiteId: text().notNull(),
    access: text({ enum: KEY_ACCESS }).notNull().default('read'),
    preview: text().notNull(),
    createdBy: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('content_website_keys_website_id_key').on(t.websiteId),
    foreignKey({
      name: 'content_website_keys_website_fkey',
      columns: [t.orgId, t.websiteId],
      foreignColumns: [websites.orgId, websites.id],
    }).onDelete('cascade'),
  ],
);
