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

// Customers sign in to a website through core (decision 42): each content website is one
// in `core_websites`, with its name and web addresses, and its core id kept here.

/** In the change's transaction: core's copy of the website follows once it commits. */
export const queueSaveInCore = (tx: Tx, orgId: string, websiteId: string) =>
  enqueueJob(tx, { orgId, name: JOBS.saveWebsite, payload: { websiteId } });

const isUnknownWebsite = (error: unknown) =>
  error instanceof ORPCError && error.code === 'UNKNOWN_WEBSITE';

/**
 * Saves the website in core as it is now, or removes core's when it is gone, and keeps the
 * core id; the website's core id, or null when it is gone. Safe to repeat.
 */
export const saveInCore = async (orgId: string, websiteId: string) => {
  const [website] = await withOrg(orgId, (tx) =>
    tx
      .select({ name: websites.name, origins: websites.origins, coreId: websites.coreWebsiteId })
      .from(websites)
      .where(eq(websites.id, websiteId)),
  );

  if (!website) {
    await core
      .forOrg(orgId)
      .websites.remove({ recordId: websiteId })
      .catch((error: unknown) => {
        if (!isUnknownWebsite(error)) throw error;
      });

    return null;
  }

  const saved = await core.forOrg(orgId).websites.save({
    recordId: websiteId,
    name: website.name.slice(0, 200),
    origins: website.origins,
  });

  if (saved.id !== website.coreId) {
    await withOrg(orgId, (tx) =>
      tx.update(websites).set({ coreWebsiteId: saved.id }).where(eq(websites.id, websiteId)),
    );
  }

  return saved.id;
};

/** The website's core id, saving it in core the first time (websites made before sign-in). */
export const coreWebsiteIdOf = async (
  orgId: string,
  website: { id: string; coreWebsiteId: string | null },
) => website.coreWebsiteId ?? (await saveInCore(orgId, website.id));

/**
 * The id a website's sign-in calls send core as `website`, for a website saved before it had one
 * (`websites.get` has it after that). It may save the website in core, so it is a change.
 */
const signIn = callsCore(PERMISSIONS.view)
  .input(z.object({ id: Id }))
  .output(z.object({ coreWebsiteId: z.string() }))
  .handler(async ({ input, context: { member } }) => {
    const website = await withOrg(member.orgId, (tx) => openWebsite(tx, member, input.id));
    const coreWebsiteId = await coreWebsiteIdOf(member.orgId, website);

    if (!coreWebsiteId) throw new ORPCError('NOT_FOUND', { message: 'No such website' });

    return { coreWebsiteId };
  });

export const signInProcedures = { signIn };
