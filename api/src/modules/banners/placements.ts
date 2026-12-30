import { ORPCError } from '@orpc/server';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { BANNER_ROTATIONS } from '#/db/enums.ts';
import { bannerPlacements, banners } from '#/db/schema/banners.ts';
import { reads, writes } from '#/orpc.ts';
import { trackFields } from '../activity.ts';
import { recordActivity, recordChanges } from '../activity-log/record.ts';
import { Id, Name } from '../inputs.ts';
import { columnsOf, Removed } from '../outputs.ts';
import { openBannerWebsite } from './live.ts';

const columns = columnsOf(bannerPlacements);

export const Placement = createSelectSchema(bannerPlacements).omit({ orgId: true });

/** What the site asks for a placement by, such as `home-top`. */
const Code = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9][a-z0-9_-]*$/u, 'Use lowercase letters, numbers, - and _');

const Size = z.number().int().min(1).max(10_000).nullable();

const PlacementFields = z.object({
  code: Code,
  name: Name,
  width: Size,
  height: Size,
  rotation: z.enum(BANNER_ROTATIONS),
  afterParagraph: z.number().int().min(0).max(1000).nullable(),
});

/** The fields the activity log keeps the changes of. */
const TRACKED = trackFields<keyof z.infer<typeof Placement>>([
  'name',
  'code',
  'width',
  'height',
  'rotation',
  'afterParagraph',
]);

/** The placement as the activity log names it. */
const objectOf = (row: Pick<z.infer<typeof Placement>, 'id' | 'websiteId' | 'name'>) => ({
  websiteId: row.websiteId,
  objectType: 'bannerPlacement' as const,
  objectId: row.id,
  objectName: row.name,
});

const openPlacement = async (tx: Tx, id: string) => {
  const [placement] = await tx
    .select(columns)
    .from(bannerPlacements)
    .where(eq(bannerPlacements.id, id));

  if (!placement) throw new ORPCError('NOT_FOUND', { message: 'No such placement' });

  return placement;
};

/** Refuses a code another placement on the website has. */
const freeCode = async (tx: Tx, websiteId: string, code: string, selfId?: string) => {
  const [taken] = await tx
    .select({ id: bannerPlacements.id })
    .from(bannerPlacements)
    .where(
      and(
        eq(bannerPlacements.websiteId, websiteId),
        eq(bannerPlacements.code, code),
        selfId ? ne(bannerPlacements.id, selfId) : undefined,
      ),
    );

  if (taken) throw new ORPCError('CONFLICT', { message: 'Another placement has this code' });
};

const list = reads(PERMISSIONS.banners)
  .route({ summary: "Lists a website's banner placements by name" })
  .input(z.object({ websiteId: Id }))
  .output(z.array(Placement))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openBannerWebsite(tx, member, input.websiteId);

    return tx
      .select(columns)
      .from(bannerPlacements)
      .where(eq(bannerPlacements.websiteId, website.id))
      .orderBy(asc(bannerPlacements.name));
  });

const get = reads(PERMISSIONS.banners)
  .route({ summary: 'Returns one banner placement' })
  .input(z.object({ id: Id }))
  .output(Placement)
  .handler(async ({ input, context: { tx, member } }) => {
    const placement = await openPlacement(tx, input.id);

    await openBannerWebsite(tx, member, placement.websiteId);

    return placement;
  });

const create = writes(PERMISSIONS.banners)
  .route({ summary: 'Adds a placement, a slot on the website that banners fill' })
  .input(
    PlacementFields.partial({
      width: true,
      height: true,
      rotation: true,
      afterParagraph: true,
    }).extend({ websiteId: Id }),
  )
  .output(Placement)
  .handler(async ({ input: { websiteId, ...fields }, context: { tx, member } }) => {
    const website = await openBannerWebsite(tx, member, websiteId, { lock: true });

    await freeCode(tx, website.id, fields.code);

    const [placement] = await tx
      .insert(bannerPlacements)
      .values({ ...fields, orgId: website.orgId, websiteId: website.id })
      .returning(columns);

    if (!placement) throw new ORPCError('INTERNAL_SERVER_ERROR');

    await recordActivity(tx, member, [{ ...objectOf(placement), action: 'created' }]);

    return placement;
  });

const update = writes(PERMISSIONS.banners)
  .route({ summary: 'Changes a banner placement' })
  .input(PlacementFields.partial().extend({ id: Id }))
  .output(Placement)
  .handler(async ({ input: { id, ...fields }, context: { tx, member } }) => {
    const existing = await openPlacement(tx, id);
    const website = await openBannerWebsite(tx, member, existing.websiteId, { lock: true });

    if (fields.code) await freeCode(tx, website.id, fields.code, id);

    const [placement] = await tx
      .update(bannerPlacements)
      .set({ ...fields, updatedAt: new Date() })
      .where(eq(bannerPlacements.id, id))
      .returning(columns);

    if (!placement) throw new ORPCError('NOT_FOUND', { message: 'No such placement' });

    await recordChanges(
      tx,
      member,
      objectOf(placement),
      { before: existing, after: placement },
      TRACKED,
    );

    return placement;
  });

/** Its banners leave it and stay in their other placements. */
const remove = writes(PERMISSIONS.banners)
  .route({ summary: 'Deletes a banner placement; its banners stay in their other placements' })
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    const existing = await openPlacement(tx, input.id);

    await openBannerWebsite(tx, member, existing.websiteId);
    await tx
      .update(banners)
      .set({ placementIds: sql`array_remove(${banners.placementIds}, ${input.id})` })
      .where(
        and(
          eq(banners.websiteId, existing.websiteId),
          sql`${input.id} = any(${banners.placementIds})`,
        ),
      );
    await tx.delete(bannerPlacements).where(eq(bannerPlacements.id, input.id));
    await recordActivity(tx, member, [{ ...objectOf(existing), action: 'deleted' }]);

    return { id: input.id };
  });

export const placementProcedures = { list, get, create, update, remove };
