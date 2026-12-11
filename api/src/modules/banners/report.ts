import { and, asc, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { BANNER_STATUSES } from '#/db/enums.ts';
import { banners, bannerStats } from '#/db/schema/banners.ts';
import { reads } from '#/orpc.ts';
import { Id } from '../inputs.ts';
import { utcDay } from '../posts/views.ts';
import { openBannerWebsite } from './live.ts';

const Figures = { impressions: z.number(), clicks: z.number() };

export const BannerReport = z.object({
  /** Every banner of the website, those with no views in the range too, most viewed first. */
  banners: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      advertiserId: z.string().nullable(),
      status: z.enum(BANNER_STATUSES),
      placementIds: z.array(z.string()),
      startsAt: z.date().nullable(),
      endsAt: z.date().nullable(),
      ...Figures,
    }),
  ),
  /** The website's views and clicks each day of the range that had any. */
  days: z.array(z.object({ day: z.string(), ...Figures })),
});

const impressions = sql<number>`coalesce(sum(${bannerStats.impressions}), 0)`.mapWith(Number);
const clicks = sql<number>`coalesce(sum(${bannerStats.clicks}), 0)`.mapWith(Number);

/** Each banner's views and clicks between two days, and the website's day by day. */
const get = reads(PERMISSIONS.banners)
  .route({
    summary:
      "A website's banners with their views and clicks between `from` and `to` (ISO date-times; all time without `from`), and the totals each day",
  })
  .input(
    z
      .object({ websiteId: Id, from: z.date().optional(), to: z.date().optional() })
      .refine(({ from, to }) => !from || !to || from <= to, 'The range ends before it starts'),
  )
  .output(BannerReport)
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openBannerWebsite(tx, member, input.websiteId);

    const inRange = and(
      input.from ? gte(bannerStats.day, utcDay(input.from)) : undefined,
      lte(bannerStats.day, utcDay(input.to ?? new Date())),
    );

    const rows = await tx
      .select({
        id: banners.id,
        name: banners.name,
        advertiserId: banners.advertiserId,
        status: banners.status,
        placementIds: banners.placementIds,
        startsAt: banners.startsAt,
        endsAt: banners.endsAt,
        impressions,
        clicks,
      })
      .from(banners)
      .leftJoin(bannerStats, and(eq(bannerStats.bannerId, banners.id), inRange))
      .where(eq(banners.websiteId, website.id))
      .groupBy(banners.id)
      .orderBy(desc(impressions), asc(banners.name));

    const days = await tx
      .select({ day: bannerStats.day, impressions, clicks })
      .from(bannerStats)
      .innerJoin(banners, eq(banners.id, bannerStats.bannerId))
      .where(and(eq(banners.websiteId, website.id), inRange))
      .groupBy(bannerStats.day)
      .orderBy(asc(bannerStats.day));

    return { banners: rows, days };
  });

export const bannerReportProcedures = { get };
