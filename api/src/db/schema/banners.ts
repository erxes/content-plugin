import {
  boolean,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  primaryKey,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';
import { createdAt, emptyTextArray, id, orgId, updatedAt, websiteId } from '../columns.ts';
import { BANNER_KINDS, BANNER_ROTATIONS, BANNER_STATUSES } from '../enums.ts';
import { table } from '../table.ts';
import type { Attachment } from './shapes.ts';
import { websiteRef } from './website-ref.ts';

/**
 * A slot on a website's pages that banners fill, such as the top of the home page. The site
 * asks for a placement's banners by its `code`.
 */
export const bannerPlacements = table(
  'banner_placements',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    code: text().notNull(),
    name: text().notNull(),
    /** The slot's size in pixels, for the preview and the site; null: any. */
    width: integer(),
    height: integer(),
    rotation: text({ enum: BANNER_ROTATIONS }).notNull().default('random'),
    /** In a post's body: the paragraph the banner follows; null: the site places it. */
    afterParagraph: integer(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_banner_placements_website_fkey', t),
    unique('content_banner_placements_code_key').on(t.orgId, t.websiteId, t.code),
  ],
);

/**
 * An ad: an image with a link or HTML, in one or more placements, live while it is active and
 * between its dates. Empty `categoryIds`, `languages` or `devices` match every one.
 */
export const banners = table(
  'banners',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    name: text().notNull(),
    /** Core's company that pays for the banner; null: none named. */
    advertiserId: text(),
    placementIds: text().array().notNull().default(emptyTextArray),
    kind: text({ enum: BANNER_KINDS }).notNull().default('image'),
    image: jsonb().$type<Attachment>(),
    /** Shown on phones instead of `image`; null: `image` everywhere. */
    mobileImage: jsonb().$type<Attachment>(),
    html: text().notNull().default(''),
    link: text().notNull().default(''),
    altText: text().notNull().default(''),
    newTab: boolean().notNull().default(true),
    status: text({ enum: BANNER_STATUSES }).notNull().default('draft'),
    startsAt: timestamp({ withTimezone: true }),
    endsAt: timestamp({ withTimezone: true }),
    /** A placement that shows one banner picks it by weight: 2 shows twice as often as 1. */
    weight: integer().notNull().default(1),
    categoryIds: text().array().notNull().default(emptyTextArray),
    languages: text().array().notNull().default(emptyTextArray),
    devices: text().array().notNull().default(emptyTextArray),
    createdBy: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_banners_website_fkey', t),
    // Stats reference (org_id, id). A constraint, not an index, so it exists before their key.
    unique('content_banners_org_id_key').on(t.orgId, t.id),
    index('content_banners_website_status_idx').on(t.orgId, t.websiteId, t.status),
  ],
);

/** A banner's views and clicks, one row a day, added to in place. */
export const bannerStats = table(
  'banner_stats',
  {
    orgId: orgId(),
    bannerId: text().notNull(),
    day: date({ mode: 'string' }).notNull(),
    impressions: integer().notNull().default(0),
    clicks: integer().notNull().default(0),
  },
  (t) => [
    primaryKey({ name: 'content_banner_stats_pkey', columns: [t.orgId, t.bannerId, t.day] }),
    foreignKey({
      name: 'content_banner_stats_banner_fkey',
      columns: [t.orgId, t.bannerId],
      foreignColumns: [banners.orgId, banners.id],
    }).onDelete('cascade'),
    index('content_banner_stats_day_idx').on(t.orgId, t.day),
  ],
);
