import { enqueueJob } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { core, JOBS, PERMISSIONS } from '#/core.ts';
import { type Tx, withOrg } from '#/db/client.ts';
import { websites } from '#/db/schema/websites.ts';
import { callsCore } from '#/orpc.ts';
import { openWebsite } from '../access.ts';
import { Id } from '../inputs.ts';

// Customers sign in to a website through core (decision 42): each content website runs a portal
// in core, with its name and web addresses, and the portal's id kept here.

/** In the change's transaction: the website's portal follows once it commits. */
export const queueSaveInCore = (tx: Tx, orgId: string, websiteId: string) =>
  enqueueJob(tx, { orgId, name: JOBS.saveWebsite, payload: { websiteId } });

const isUnknownPortal = (error: unknown) =>
  error instanceof ORPCError && error.code === 'UNKNOWN_PORTAL';

/**
 * Saves the website's portal in core as the website is now, or takes the website off it when it
 * is gone, and keeps the portal id; the portal id, or null when the website is gone. Safe to repeat.
 *
 * The website's row stays locked until the portal id is kept, so saves of one website run one at
 * a time: core makes a record's portal on its first save, and two first saves at once would both
 * make one. A later save also cannot write an older name over a newer one.
 */
export const saveInCore = (orgId: string, websiteId: string) =>
  withOrg(orgId, async (tx) => {
    const [website] = await tx
      .select({ name: websites.name, origins: websites.origins, portalId: websites.portalId })
      .from(websites)
      .where(eq(websites.id, websiteId))
      .for('update');

    if (!website) {
      await core
        .forOrg(orgId)
        .portals.detach({ recordId: websiteId })
        .catch((error: unknown) => {
          if (!isUnknownPortal(error)) throw error;
        });

      return null;
    }

    const saved = await core.forOrg(orgId).portals.save({
      recordId: websiteId,
      name: website.name.slice(0, 200),
      origins: website.origins,
    });

    if (saved.id !== website.portalId) {
      await tx.update(websites).set({ portalId: saved.id }).where(eq(websites.id, websiteId));
    }

    return saved.id;
  });

/** The website's portal id, saving its portal in core the first time (websites made before sign-in). */
export const portalIdOf = async (orgId: string, website: { id: string; portalId: string | null }) =>
  website.portalId ?? (await saveInCore(orgId, website.id));

/**
 * The id of the portal a website runs in core, for a website saved before it had one
 * (`websites.get` has it after that). It may save the portal in core, so it is a change.
 */
const signIn = callsCore(PERMISSIONS.view)
  .input(z.object({ id: Id }))
  .output(z.object({ portalId: z.string() }))
  .handler(async ({ input, context: { member } }) => {
    const website = await withOrg(member.orgId, (tx) => openWebsite(tx, member, input.id));
    const portalId = await portalIdOf(member.orgId, website);

    if (!portalId) throw new ORPCError('NOT_FOUND', { message: 'No such website' });

    return { portalId };
  });

export const signInProcedures = { signIn };
