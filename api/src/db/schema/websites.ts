import { sql } from 'drizzle-orm';
import { boolean, check, integer, jsonb, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { createdAt, emptyTextArray, id, orgId, updatedAt } from '../columns.ts';
import {
  ACCESS_POLICIES,
  PORTAL_ACCESS,
  POST_LIST_PAGING,
  POST_STATUSES,
  POST_URL_FIELDS,
  REACTIONS,
  WEBSITE_KINDS,
} from '../enums.ts';
import { table } from '../table.ts';
import type { Attachment, Watermark } from './shapes.ts';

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
    /** A company's website, or a newsroom with its review step, banners and full reports. */
    kind: text({ enum: WEBSITE_KINDS }).notNull().default('site'),
    description: text().notNull().default(''),
    domain: text().notNull().default(''),
    publicUrl: text().notNull().default(''),
    /** The site's page that shows drafts to members (`?token=…&path=…`); empty: no site preview. */
    previewUrl: text().notNull().default(''),
    metaTitle: text().notNull().default(''),
    /** A short name for the site, for a browser tab or an installed app's name. */
    shortTitle: text().notNull().default(''),
    metaDescription: text().notNull().default(''),
    metaKeywords: text().array().notNull().default(emptyTextArray),
    metaImage: jsonb().$type<Attachment>(),
    siteLogo: jsonb().$type<Attachment>(),
    favicon: jsonb().$type<Attachment>(),
    /** Drawn on the images of posts first published since `watermarkSince`; null: off. */
    watermark: jsonb().$type<Watermark>(),
    /** When the watermark was turned on: posts published before keep their images as they are. */
    watermarkSince: timestamp({ withTimezone: true }),
    googleTrackingId: text().notNull().default(''),
    googleTagManagerId: text().notNull().default(''),
    customScripts: text().array().notNull().default(emptyTextArray),
    defaultPostStatus: text({ enum: POST_STATUSES }).notNull().default('draft'),
    /** On: visitors may comment on posts, and the website API serves the comments. */
    allowComments: boolean().notNull().default(false),
    /** On: a visitor's comment waits for a moderator before it shows. */
    commentApproval: boolean().notNull().default(true),
    /** On: visitors comment with only a name; off: only signed-in customers do. */
    guestComments: boolean().notNull().default(false),
    /** Off: the editors don't underline Mongolian misspellings. */
    spellCheck: boolean().notNull().default(true),
    /** How the post list loads for members: as they scroll, or a page at a time. */
    postListPaging: text({ enum: POST_LIST_PAGING }).notNull().default('scroll'),
    /** Posts on a page of the post list, when it loads a page at a time. */
    postListPerPage: integer().notNull().default(30),
    /**
     * The line a new post's text starts with, `{date}` written as today in the website's language,
     * such as `Улаанбаатар, {date} /МОНЦАМЭ/.`; empty: none.
     */
    postDateline: text().notNull().default(''),
    /** The reactions visitors may leave on a post that sets none of its own; empty: none. */
    postReactions: text({ enum: REACTIONS }).array().notNull().default(emptyTextArray),
    language: text().notNull().default('en'),
    /** Every language the website offers, the default included. */
    languages: text()
      .array()
      .notNull()
      .default(sql`'{en}'::text[]`),
    postUrlField: text({ enum: POST_URL_FIELDS }).notNull().default('id'),
    postUrlPrefix: text().notNull().default('/posts'),
    /**
     * A language's name in post addresses where it isn't its code, for `{language}` in
     * `postUrlPrefix`: `{ zh_cn: 'cn', ko: 'kr' }` gives `/cn/article/…` and `/kr/article/…`.
     */
    languagePaths: jsonb().$type<Record<string, string>>().notNull().default({}),
    /**
     * A category's address on the website: `{id}` or `{slug}` is the category's. A menu entry
     * linking to several categories repeats a query parameter that holds one, as
     * `/news?categoryId={id}` gives `/news?categoryId=a&categoryId=b`.
     */
    categoryUrl: text().notNull().default('/category/{slug}'),
    accessPolicy: text({ enum: ACCESS_POLICIES }).notNull().default('open'),
    /** Who may open the website when `accessPolicy` is `assigned`. */
    memberIds: text().array().notNull().default(emptyTextArray),
    /** Retired: a portal's web addresses are core's (Settings › Portals). Nothing reads or writes it. */
    origins: text().array().notNull().default(emptyTextArray),
    /** The portal a member put the website on in core, which its portal and customer tokens name; null: none yet. */
    portalId: text(),
    /** Retired: every portal is picked in core now, none the website's own. Nothing reads or writes it. */
    portalShared: boolean().notNull().default(false),
    /** Whether the portal's server may also add content through the website API, or only read. */
    portalAccess: text({ enum: PORTAL_ACCESS }).notNull().default('read'),
    /** Off: the website API (`/portal/v1`) refuses every call for the website at once. */
    portalApiEnabled: boolean().notNull().default(true),
    /** Off: banners are hidden in the plugin and the website API serves none. */
    bannersEnabled: boolean().notNull().default(false),
    /** Off: the media library is hidden in the plugin; files keep joining it. */
    mediaEnabled: boolean().notNull().default(true),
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
