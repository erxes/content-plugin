import { enqueueJob } from '@erxes/plugin-sdk';
import { and, eq, gt, lte, or, sql, type SQL } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import { JOBS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { banners } from '#/db/schema/banners.ts';
import { websites } from '#/db/schema/websites.ts';
import { inOrder } from '#/sequence.ts';
import { publishStructureChanged } from '../websites/activity.ts';

// A banner starts and stops showing at its dates with no edit. The schedule job runs at those
// times, and its cron catches a lost one, so websites hear of it.

type Timed = {
  id: string;
  status: typeof banners.$inferSelect.status;
  startsAt: Date | null;
  endsAt: Date | null;
};

/** In the change's transaction: core runs the schedule job at each time still to come. */
export const queueBannerTimes = async (tx: Tx, orgId: string, banner: Timed) => {
  if (banner.status !== 'active') return;

  const times = [banner.startsAt, banner.endsAt].filter(
    (at): at is Date => at !== null && at.getTime() > Date.now(),
  );

  await inOrder(times, (at) =>
    enqueueJob(tx, {
      orgId,
      name: JOBS.settleSchedule,
      runAt: at,
      dedupeKey: `banner:${banner.id}:${at.toISOString()}`,
    }),
  );
};

/**
 * The time passed in the last day, after the banner was last saved: an earlier one came with that
 * save's own event.
 */
const passed = (column: PgColumn): SQL | undefined =>
  and(
    lte(column, sql`now()`),
    gt(column, sql`now() - interval '1 day'`),
    gt(column, banners.updatedAt),
  );

/**
 * Publishes each active banner's start or end that has come. The event's dedupe key names the
 * time, so running this again publishes nothing more.
 */
export const announceBannerTimes = async (tx: Tx) => {
  const due = await tx
    .select({
      id: banners.id,
      name: banners.name,
      startsAt: banners.startsAt,
      endsAt: banners.endsAt,
      websiteId: websites.id,
      websiteName: websites.name,
      started: sql<boolean>`coalesce(${passed(banners.startsAt)}, false)`,
      ended: sql<boolean>`coalesce(${passed(banners.endsAt)}, false)`,
    })
    .from(banners)
    .innerJoin(websites, eq(websites.id, banners.websiteId))
    .where(
      and(
        eq(banners.status, 'active'),
        eq(websites.bannersEnabled, true),
        eq(websites.kind, 'news'),
        or(passed(banners.startsAt), passed(banners.endsAt)),
      ),
    );

  const changes = due.flatMap((banner) =>
    (
      [
        ['started', banner.started, banner.startsAt],
        ['ended', banner.ended, banner.endsAt],
      ] as const
    ).flatMap(([action, isDue, at]) =>
      isDue && at ? [{ banner, action, dedupeKey: `banner:${banner.id}:${at.toISOString()}` }] : [],
    ),
  );

  const byWebsite = Map.groupBy(changes, ({ banner }) => banner.websiteId);

  await inOrder([...byWebsite], ([id, ofWebsite]) =>
    publishStructureChanged(
      tx,
      null,
      { id, name: ofWebsite[0]?.banner.websiteName ?? '' },
      ofWebsite.map(({ banner, action, dedupeKey }) => ({
        objectType: 'banner' as const,
        objectId: banner.id,
        objectName: banner.name,
        action,
        dedupeKey,
      })),
    ),
  );
};
