import { sql } from 'drizzle-orm';
import { boolean, check, jsonb, text, uniqueIndex } from 'drizzle-orm/pg-core';
import { createdAt, emptyTextArray, id, orgId, updatedAt } from '../columns.ts';
import { ACCESS_POLICIES, PORTAL_ACCESS, POST_STATUSES, POST_URL_FIELDS } from '../enums.ts';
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
    /** The portal the website runs in core (`portals.save`), which its portal and customer tokens name. */
    portalId: text(),
    /** The website shares a portal made in Settings › Portals (`portals.attach`); core owns its origins. */
    portalShared: boolean().notNull().default(false),
    /** Whether the portal's server may also add content through the website API, or only read. */
    portalAccess: text({ enum: PORTAL_ACCESS }).notNull().default('read'),
    createdBy: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // Child tables reference (org_id, id), so a row can never point at another organisation's website.
    uniqueIndex('content_websites_org_id_key').on(t.orgId, t.id),
    uniqueIndex('content_websites_portal_id_key').on(t.orgId, t.portalId),
    check('content_websites_language_check', sql`${t.language} = any(${t.languages})`),
  ],
);
