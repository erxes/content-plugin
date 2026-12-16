import { randomInt } from 'node:crypto';
import { ORPCError } from '@orpc/server';
import { and, asc, desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { config } from '#/config.ts';
import { BANNER_DEVICES, BANNER_KINDS, BANNER_ROTATIONS } from '#/db/enums.ts';
import { bannerPlacements, banners } from '#/db/schema/banners.ts';
import { countBanners, liveNow, requireBanners } from '../banners/live.ts';
import { Id, Ids, Language } from '../inputs.ts';
import { PublicAttachment, withPublicFile } from './file-urls.ts';
import { siteLanguage } from './posts.ts';
import { siteReads } from './site.ts';

/** Where a click on a banner goes: counted, then sent on to the banner's link. */
const bannerClickUrl = (orgId: string, bannerId: string) =>
  `${config.publicUrl}/public/banners/${encodeURIComponent(orgId)}/${encodeURIComponent(bannerId)}/click`;

const PublicBanner = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(BANNER_KINDS),
  image: PublicAttachment.nullable(),
  /** For phones; null: `image` everywhere. */
  mobileImage: PublicAttachment.nullable(),
  html: z.string(),
  /** Counts the click and goes on to the advertiser; empty when the banner has no link. */
  clickUrl: z.string(),
  altText: z.string(),
  newTab: z.boolean(),
});

const PublicPlacement = z.object({
  code: z.string(),
  name: z.string(),
  width: z.number().nullable(),
  height: z.number().nullable(),
  rotation: z.enum(BANNER_ROTATIONS),
  afterParagraph: z.number().nullable(),
});

/** Matches when the banner names nothing in `column` (every one), or names `value`. */
const anyOr = (column: PgColumn, value: string | undefined): SQL | undefined => {
  if (!value) return sql`cardinality(${column}) = 0`;

  return or(sql`cardinality(${column}) = 0`, sql`${value} = any(${column})`);
};

/** One by weight: a banner of weight 2 comes up twice as often as one of weight 1. */
const pickByWeight = <T extends { weight: number }>(rows: T[]): T[] => {
  const total = rows.reduce((sum, row) => sum + row.weight, 0);

  if (!total) return [];

  let left = randomInt(total);

  const picked = rows.find((row) => {
    left -= row.weight;

    return left < 0;
  });

  return picked ? [picked] : [];
};

const list = siteReads
  .route({
    method: 'GET',
    path: '/banners',
    summary: "A placement's banners showing now",
    description:
      "For the page being shown: its post's category, the language and the device. A placement that rotates `random` gives one banner picked by weight; `all` gives every one, heaviest first, for the site to rotate. Send the ones shown to `/banners/views`, and link each to its `clickUrl`.",
  })
  .input(
    z.object({
      placement: z.string().trim().min(1).max(100),
      /** The post's category, on a post's page; left out, only banners for every category show. */
      category: Id.optional(),
      language: Language.optional(),
      /** Left out, banners for either device show. */
      device: z.enum(BANNER_DEVICES).optional(),
    }),
  )
  .output(z.object({ placement: PublicPlacement, banners: z.array(PublicBanner) }))
  .handler(async ({ input, context: { tx, website } }) => {
    requireBanners(website);

    const language = siteLanguage(website, input.language);

    const [placement] = await tx
      .select()
      .from(bannerPlacements)
      .where(
        and(eq(bannerPlacements.websiteId, website.id), eq(bannerPlacements.code, input.placement)),
      );

    if (!placement) throw new ORPCError('NOT_FOUND', { message: 'No such placement' });

    const rows = await tx
      .select()
      .from(banners)
      .where(
        and(
          eq(banners.websiteId, website.id),
          sql`${placement.id} = any(${banners.placementIds})`,
          liveNow(),
          anyOr(banners.categoryIds, input.category),
          anyOr(banners.languages, language),
          input.device ? anyOr(banners.devices, input.device) : undefined,
        ),
      )
      .orderBy(desc(banners.weight), asc(banners.createdAt));

    const shown = placement.rotation === 'random' ? pickByWeight(rows) : rows;

    return {
      placement,
      banners: shown.map((banner) => ({
        id: banner.id,
        name: banner.name,
        kind: banner.kind,
        image: withPublicFile(website.orgId, banner.image),
        mobileImage: withPublicFile(website.orgId, banner.mobileImage),
        html: banner.html,
        clickUrl: banner.link ? bannerClickUrl(website.orgId, banner.id) : '',
        altText: banner.altText,
        newTab: banner.newTab,
      })),
    };
  });

/** Counts the banners a page showed; banners not showing now are left out. */
const views = siteReads
  .route({
    method: 'POST',
    path: '/banners/views',
    summary: 'Count banner views',
    description: 'Send the banners a page showed, once each, when they came into view.',
  })
  .input(z.object({ ids: Ids.max(50) }))
  .output(z.object({ counted: z.number() }))
  .handler(async ({ input, context: { tx, website } }) => {
    requireBanners(website);

    const live = await tx
      .select({ id: banners.id })
      .from(banners)
      .where(and(eq(banners.websiteId, website.id), inArray(banners.id, input.ids), liveNow()));

    await countBanners(
      tx,
      website.orgId,
      live.map((banner) => banner.id),
      'impressions',
    );

    return { counted: live.length };
  });

export const publicBanners = { banners: { list, views } };
