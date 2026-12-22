import type { CustomerSignIn, PortalKeyKind } from '@erxes/plugin-sdk';
import { ORPCError, os } from '@orpc/server';
import { eq } from 'drizzle-orm';
import { type Tx, withOrg } from '#/db/client.ts';
import type { PORTAL_ACCESS } from '#/db/enums.ts';
import { websites } from '#/db/schema/websites.ts';
import { portalRead } from './read-limit.ts';
import type { Website } from '../access.ts';

/**
 * A website's request: the organisation and website its portal token (or core's agent's customer
 * token) opens, and the customer if one signed in.
 */
export interface Site {
  orgId: string;
  websiteId: string;
  /** The website's `portalAccess`. */
  access: (typeof PORTAL_ACCESS)[number];
  /** The portal token's key: `secret` from a server, `publishable` from an app; null for core's agent. */
  keyKind: PortalKeyKind | null;
  /** Verified with core, for this organisation. */
  customer: CustomerSignIn | null;
}

const base = os.$context<{ site: Site }>();

/**
 * A website procedure. It runs in the organisation's transaction with the website row loaded
 * (`context.website`); a change also needs the website's portal access set to write, and takes
 * the website row for the transaction. Anyone can read a publishable key, so an app adds content
 * only as a signed-in customer; the website's own content comes from its server's secret key.
 */
const inSite = (change: boolean) =>
  base.middleware(({ context: { site }, next }) => {
    if (change && site.access !== 'write') {
      throw new ORPCError('FORBIDDEN', { message: "This website's portal can only read" });
    }

    if (change && site.keyKind !== 'secret' && !site.customer) {
      throw new ORPCError('FORBIDDEN', {
        message: "Sign in to add content, or call from the website's server with a secret key",
      });
    }

    const run = () =>
      withOrg(site.orgId, async (tx: Tx) => {
        const query = tx.select().from(websites).where(eq(websites.id, site.websiteId));
        const [website]: Website[] = await (change ? query.for('update') : query);

        if (!website) throw new ORPCError('UNAUTHORIZED', { message: 'Invalid portal token' });

        return next({ context: { tx, website, customer: site.customer } });
      });

    return change ? run() : portalRead(site.orgId, run);
  });

export const siteReads = base.use(inSite(false));

/**
 * A website procedure that calls core. It runs outside any transaction, so a slow core call holds
 * no connection; it opens one only for what it reads (`context.site` names the organisation).
 */
export const siteCallsCore = base;

export const siteWrites = base.use(inSite(true));
