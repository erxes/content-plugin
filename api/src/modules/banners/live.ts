import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, eq, gt, isNull, lte, or, sql } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import { banners, bannerStats } from '#/db/schema/banners.ts';
import { openWebsite, type Website } from '../access.ts';
import { isNewsroom } from '../newsroom.ts';
import { utcDay } from '../posts/views.ts';

/** Banners stay hidden, in the plugin and on the site, until a news website turns them on. */
export const requireBanners = (website: Website) => {
  if (!website.bannersEnabled || !isNewsroom(website)) {
    throw new ORPCError('FORBIDDEN', { message: 'Banners are off for this website' });
  }

  return website;
};

/** The website, when the member may open it and it has banners on. */
export const openBannerWebsite = async (
  tx: Tx,
  member: PluginMember,
  websiteId: string,
  options?: { lock?: boolean },
) => requireBanners(await openWebsite(tx, member, websiteId, options));

/** Banners showing now: active, started and not yet ended. */
export const liveNow = () =>
  and(
    eq(banners.status, 'active'),
    or(isNull(banners.startsAt), lte(banners.startsAt, sql`now()`)),
    or(isNull(banners.endsAt), gt(banners.endsAt, sql`now()`)),
  );

/** Adds one view or click to each banner's count for today; a banner named twice counts once. */
export const countBanners = async (
  tx: Tx,
  orgId: string,
  bannerIds: string[],
  what: 'impressions' | 'clicks',
) => {
  const ids = [...new Set(bannerIds)];

  if (!ids.length) return;

  const day = utcDay(new Date());

  await tx
    .insert(bannerStats)
    .values(ids.map((bannerId) => ({ orgId, bannerId, day, [what]: 1 })))
    .onConflictDoUpdate({
      target: [bannerStats.orgId, bannerStats.bannerId, bannerStats.day],
      set: { [what]: sql`${bannerStats[what]} + 1` },
    });
};
