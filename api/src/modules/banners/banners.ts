import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, count, desc, eq, ilike, inArray, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { BANNER_DEVICES, BANNER_KINDS, BANNER_STATUSES } from '#/db/enums.ts';
import { bannerPlacements, banners, bannerStats } from '#/db/schema/banners.ts';
import { categories } from '#/db/schema/posts.ts';
import { Attachment } from '#/db/schema/shapes.ts';
import { reads, writes } from '#/orpc.ts';
import type { Website } from '../access.ts';
import { trackFields } from '../activity.ts';
import { recordActivity, recordChanges } from '../activity-log/record.ts';
import { Id, Ids, Language, Name, Paging } from '../inputs.ts';
import { columnsOf, Removed } from '../outputs.ts';
import { live } from '../trash/live.ts';
import { openBannerWebsite } from './live.ts';

const columns = columnsOf(banners);

export const Banner = createSelectSchema(banners, {
  image: Attachment.nullable(),
  mobileImage: Attachment.nullable(),
}).omit({ orgId: true });

/** Views and clicks since the banner was made. */
const Totals = { impressions: z.number(), clicks: z.number() };

const Link = z
  .string()
  .trim()
  .max(2000)
  .refine((link) => link === '' || /^https?:\/\//iu.test(link), {
    message: 'Start the link with http:// or https://',
  });

const BannerFields = z.object({
  name: Name,
  advertiserId: Id.nullable(),
  placementIds: Ids,
  kind: z.enum(BANNER_KINDS),
  image: Attachment.nullable(),
  mobileImage: Attachment.nullable(),
  html: z.string().max(100_000),
  link: Link,
  altText: z.string().trim().max(500),
  newTab: z.boolean(),
  status: z.enum(BANNER_STATUSES),
  startsAt: z.coerce.date().nullable(),
  endsAt: z.coerce.date().nullable(),
  weight: z.number().int().min(1).max(100),
  categoryIds: Ids,
  languages: z.array(Language).max(50),
  devices: z.array(z.enum(BANNER_DEVICES)).max(BANNER_DEVICES.length),
});

/** What `checkBanner` reads: a new banner's fields, or a saved one with the change on top. */
type BannerValues = Partial<
  Pick<
    z.infer<typeof BannerFields>,
    'placementIds' | 'categoryIds' | 'startsAt' | 'endsAt' | 'status' | 'kind' | 'html' | 'image'
  >
>;

/** What the banners list's filter bar narrows by. */
const BANNER_FIELDS = {
  'subject.name': { type: 'text', expr: banners.name },
  'subject.status': { type: 'select', expr: banners.status },
  'subject.placementIds': { type: 'select', expr: banners.placementIds, array: true },
  'subject.startsAt': { type: 'date', expr: banners.startsAt },
  'subject.endsAt': { type: 'date', expr: banners.endsAt },
  'subject.createdBy': { type: 'member', expr: banners.createdBy },
  'subject.createdAt': { type: 'date', expr: banners.createdAt },
} satisfies FilterFields;

/** Refuses ids that aren't the website's own rows in `table`. */
const requireOwn = async (
  tx: Tx,
  table: typeof bannerPlacements | typeof categories,
  websiteId: string,
  ids: string[] | undefined,
  message: string,
) => {
  const wanted = [...new Set(ids ?? [])];

  if (!wanted.length) return;

  const [found] = await tx
    .select({ value: count() })
    .from(table)
    .where(
      and(
        eq(table.websiteId, websiteId),
        inArray(table.id, wanted),
        table === categories ? live(categories) : undefined,
      ),
    );

  if ((found?.value ?? 0) !== wanted.length) throw new ORPCError('BAD_REQUEST', { message });
};

/**
 * A banner as it will be saved: its placements and categories are the website's, it ends after
 * it starts, and an active one has what it shows.
 */
const checkBanner = async (tx: Tx, website: Website, banner: BannerValues) => {
  await requireOwn(
    tx,
    bannerPlacements,
    website.id,
    banner.placementIds,
    'A placement is not on this website',
  );
  await requireOwn(
    tx,
    categories,
    website.id,
    banner.categoryIds,
    'A category is not on this website',
  );

  if (banner.startsAt && banner.endsAt && banner.endsAt <= banner.startsAt) {
    throw new ORPCError('BAD_REQUEST', { message: 'The banner ends before it starts' });
  }

  if (banner.status !== 'active') return;

  if (banner.kind === 'html' ? !banner.html?.trim() : !banner.image) {
    throw new ORPCError('BAD_REQUEST', {
      message:
        banner.kind === 'html'
          ? 'Add the HTML before you turn it on'
          : 'Add an image before you turn it on',
    });
  }
};

const totals = (tx: Tx) =>
  tx
    .select({
      bannerId: bannerStats.bannerId,
      impressions: sql<number>`sum(${bannerStats.impressions})`.mapWith(Number).as('impressions'),
      clicks: sql<number>`sum(${bannerStats.clicks})`.mapWith(Number).as('clicks'),
    })
    .from(bannerStats)
    .groupBy(bannerStats.bannerId)
    .as('totals');

/** A page of the website's banners, newest first, each with its views and clicks so far. */
const list = reads(PERMISSIONS.banners)
  .route({
    summary:
      "Lists a website's banners newest first, by search or filter, with views and clicks so far",
  })
  .input(
    Paging.extend({
      websiteId: Id,
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
    }),
  )
  .output(z.object({ banners: z.array(Banner.extend(Totals)), totalCount: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openBannerWebsite(tx, member, input.websiteId);

    const where = and(
      eq(banners.websiteId, website.id),
      input.search ? ilike(banners.name, `%${escapeLike(input.search)}%`) : undefined,
      compileFilter(BANNER_FIELDS, input.filter, { me: member.userId }),
    );

    const sums = totals(tx);

    const rows = await tx
      .select({
        ...columns,
        impressions: sql<number>`coalesce(${sums.impressions}, 0)`.mapWith(Number),
        clicks: sql<number>`coalesce(${sums.clicks}, 0)`.mapWith(Number),
      })
      .from(banners)
      .leftJoin(sums, eq(sums.bannerId, banners.id))
      .where(where)
      .orderBy(desc(banners.createdAt))
      .limit(input.perPage)
      .offset((input.page - 1) * input.perPage);

    const [total] = await tx.select({ value: count() }).from(banners).where(where);

    return { banners: rows, totalCount: total?.value ?? 0 };
  });

/** The fields the activity log keeps the changes of. */
const TRACKED = trackFields<keyof z.infer<typeof Banner>>(
  [
    'name',
    'advertiserId',
    'placementIds',
    'kind',
    'link',
    'altText',
    'newTab',
    'status',
    'startsAt',
    'endsAt',
    'weight',
    'categoryIds',
    'languages',
    'devices',
  ],
  ['image', 'mobileImage', 'html'],
);

/** The banner as the activity log names it. */
const objectOf = (row: Pick<z.infer<typeof Banner>, 'id' | 'websiteId' | 'name'>) => ({
  websiteId: row.websiteId,
  objectType: 'banner' as const,
  objectId: row.id,
  objectName: row.name,
});

const openBanner = async (tx: Tx, id: string) => {
  const [banner] = await tx.select(columns).from(banners).where(eq(banners.id, id));

  if (!banner) throw new ORPCError('NOT_FOUND', { message: 'No such banner' });

  return banner;
};

const get = reads(PERMISSIONS.banners)
  .route({ summary: 'Returns one banner' })
  .input(z.object({ id: Id }))
  .output(Banner)
  .handler(async ({ input, context: { tx, member } }) => {
    const banner = await openBanner(tx, input.id);

    await openBannerWebsite(tx, member, banner.websiteId);

    return banner;
  });

const create = writes(PERMISSIONS.banners)
  .route({ summary: 'Adds a banner to a website; it shows once it is active and its dates allow' })
  .input(BannerFields.partial().extend({ websiteId: Id, name: Name }))
  .output(Banner)
  .handler(async ({ input: { websiteId, ...fields }, context: { tx, member } }) => {
    const website = await openBannerWebsite(tx, member, websiteId);

    await checkBanner(tx, website, fields);

    const [banner] = await tx
      .insert(banners)
      .values({ ...fields, orgId: website.orgId, websiteId: website.id, createdBy: member.userId })
      .returning(columns);

    if (!banner) throw new ORPCError('INTERNAL_SERVER_ERROR');

    await recordActivity(tx, member, [{ ...objectOf(banner), action: 'created' }]);

    return banner;
  });

const update = writes(PERMISSIONS.banners)
  .route({ summary: 'Changes a banner' })
  .input(BannerFields.partial().extend({ id: Id }))
  .output(Banner)
  .handler(async ({ input: { id, ...fields }, context: { tx, member } }) => {
    const existing = await openBanner(tx, id);
    const website = await openBannerWebsite(tx, member, existing.websiteId);

    await checkBanner(tx, website, { ...existing, ...fields });

    const [banner] = await tx
      .update(banners)
      .set({ ...fields, updatedAt: new Date() })
      .where(eq(banners.id, id))
      .returning(columns);

    if (!banner) throw new ORPCError('NOT_FOUND', { message: 'No such banner' });

    await recordChanges(tx, member, objectOf(banner), { before: existing, after: banner }, TRACKED);

    return banner;
  });

const remove = writes(PERMISSIONS.banners)
  .route({ summary: 'Deletes a banner and its counts' })
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    const existing = await openBanner(tx, input.id);

    await openBannerWebsite(tx, member, existing.websiteId);
    await tx.delete(banners).where(eq(banners.id, input.id));
    await recordActivity(tx, member, [{ ...objectOf(existing), action: 'deleted' }]);

    return { id: input.id };
  });

export const bannerProcedures = { list, get, create, update, remove };
