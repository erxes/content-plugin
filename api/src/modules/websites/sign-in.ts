import { WebOrigin } from '@erxes/core-contract';
import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { config, PLUGIN } from '#/config.ts';
import { core, PERMISSIONS } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { websites } from '#/db/schema/websites.ts';
import { logger } from '#/logger.ts';
import { callsCore, reads, readsCore } from '#/orpc.ts';
import { openWebsite } from '../access.ts';
import { Id } from '../inputs.ts';
import { columnsOf } from '../outputs.ts';
import { publishWebsiteChanged } from './activity.ts';

// Customers sign in to a website through core (decision 42), on the portal a member picked for
// it: one made in Settings › Portals, or a new one. A website gets a portal only that way. Core
// owns the portal's name and web addresses; the website keeps only its id.
//
// Core's portal calls write core's audit log for the organisation, so core is called with no
// transaction open, and the website's row is written after.

const columns = columnsOf(websites);

/** Where a portal's customers sign in from, as core takes them. */
const Origins = z
  .array(WebOrigin)
  .max(20)
  .refine((list) => new Set(list).size === list.length, 'each web address once');

/** A portal made in Settings › Portals with no website on it, or a new portal for the website. */
export const PortalChoice = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('existing'), portalId: Id }),
  z.object({ kind: z.literal('new'), name: z.string().trim().min(1).max(200), origins: Origins }),
]);

type PortalChoice = z.infer<typeof PortalChoice>;

const isUnknownPortal = (error: unknown) =>
  error instanceof ORPCError && error.code === 'UNKNOWN_PORTAL';

/** Takes the website off its portal in core; a website on none is already off. */
const detach = (orgId: string, websiteId: string) =>
  core
    .forOrg(orgId)
    .portals.detach({ recordId: websiteId })
    .catch((error: unknown) => {
      if (!isUnknownPortal(error)) throw error;
    });

/**
 * A removed website comes off its portal in core; the portal and its accounts stay the
 * organisation's. The website is gone already, so a failure is logged, not thrown.
 */
export const leavePortal = (orgId: string, websiteId: string) =>
  detach(orgId, websiteId).catch((error: unknown) => {
    logger.error({ err: error, orgId, websiteId }, 'website not taken off its portal in core');
  });

/** Refuses a portal core doesn't have, or one with a website on it: a portal takes one. */
export const assertPortalFree = async (orgId: string, portalId: string) => {
  const portal = await core
    .forOrg(orgId)
    .portals.get({ id: portalId })
    .catch((error: unknown) => {
      if (error instanceof ORPCError && error.code === 'NOT_FOUND')
        throw new ORPCError('NOT_FOUND', { message: 'No such portal' });

      throw error;
    });

  if (portal.plugins.includes(PLUGIN))
    throw new ORPCError('BAD_REQUEST', {
      message: 'That portal already has a website on it — a portal takes one',
    });
};

/**
 * Puts the website on the chosen portal in core and answers the portal's id. A new portal is
 * made by `portals.save`, which would rename the website's current portal instead, so the
 * website comes off that one first.
 */
const joinPortal = async (
  orgId: string,
  website: { id: string; portalId: string | null },
  choice: PortalChoice,
) => {
  if (choice.kind === 'existing') {
    await assertPortalFree(orgId, choice.portalId);
    await core.forOrg(orgId).portals.attach({ id: choice.portalId, recordId: website.id });

    return choice.portalId;
  }

  if (website.portalId) await detach(orgId, website.id);

  const saved = await core
    .forOrg(orgId)
    .portals.save({ recordId: website.id, name: choice.name, origins: choice.origins });

  return saved.id;
};

/**
 * Joins the website to the chosen portal, then keeps the portal's id on the website, with the
 * change on its timeline when `actor` made it. A website removed meanwhile comes off it again.
 */
export const setWebsitePortal = async (
  orgId: string,
  actor: PluginMember | null,
  website: { id: string; portalId: string | null },
  choice: PortalChoice,
) => {
  const portalId = await joinPortal(orgId, website, choice);

  const saved = await withOrg(orgId, async (tx) => {
    const [before] = await tx
      .select(columns)
      .from(websites)
      .where(eq(websites.id, website.id))
      .for('update');

    if (!before) return null;

    const [after] = await tx
      .update(websites)
      .set({ portalId })
      .where(eq(websites.id, website.id))
      .returning(columns);

    if (after && actor) await publishWebsiteChanged(tx, actor, before, after);

    return after ?? null;
  });

  if (!saved) {
    await leavePortal(orgId, website.id);

    throw new ORPCError('NOT_FOUND', { message: 'No such website' });
  }

  return { ...saved, portalId };
};

/**
 * The id of the portal the website runs in core, which its portal keys and customer tokens name,
 * and the website API's address its apps and server call; NOT_FOUND until a member picks one.
 */
const signIn = reads(PERMISSIONS.view)
  .route({
    summary:
      "Returns the id of the portal the website's customers sign in through and the portal API address its apps call; 404 until it has a portal",
  })
  .input(z.object({ id: Id }))
  .output(z.object({ portalId: z.string(), address: z.string() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const { portalId } = await openWebsite(tx, member, input.id);

    if (!portalId) throw new ORPCError('NOT_FOUND', { message: 'This website has no portal yet' });

    return { portalId, address: `${config.publicUrl}/portal/v1` };
  });

/** The organisation's portals in core, each with the plugins on it: a new website picks one too. */
const portals = readsCore(PERMISSIONS.manage)
  .route({ summary: "Lists the organisation's portals in core, with the plugins on each" })
  .output(z.array(z.object({ id: z.string(), name: z.string(), plugins: z.array(z.string()) })))
  .handler(async ({ context: { member } }) => {
    const { data } = await core.forOrg(member.orgId).portals.list({});

    return data.map((portal) => ({ id: portal.id, name: portal.name, plugins: portal.plugins }));
  });

/** Moves the website to a portal made in Settings › Portals, or to a new one. */
const setPortal = callsCore(PERMISSIONS.manage)
  .route({
    summary:
      'Moves a website to a free portal from Settings › Portals, or to a new portal made in core with its name and web addresses',
  })
  .input(z.object({ id: Id, portal: PortalChoice }))
  .output(z.object({ portalId: z.string() }))
  .handler(async ({ input, context: { member } }) => {
    const website = await withOrg(member.orgId, (tx) => openWebsite(tx, member, input.id));

    if (input.portal.kind === 'existing' && input.portal.portalId === website.portalId)
      return { portalId: input.portal.portalId };

    const { portalId } = await setWebsitePortal(member.orgId, member, website, input.portal);

    return { portalId };
  });

export const signInProcedures = { signIn, portals, setPortal };
