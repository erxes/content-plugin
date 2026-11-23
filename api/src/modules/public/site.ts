import type { CustomerSignIn } from '@erxes/plugin-sdk';
import { ORPCError, os } from '@orpc/server';
import { eq } from 'drizzle-orm';
import { type Tx, withOrg } from '#/db/client.ts';
import type { KEY_ACCESS } from '#/db/enums.ts';
import { websites } from '#/db/schema/websites.ts';
import type { Website } from '../access.ts';

/** A website's request: the organisation and website its key opens, and the customer if one signed in. */
export interface Site {
  orgId: string;
  websiteId: string;
  access: (typeof KEY_ACCESS)[number];
  /** Verified with core, for this organisation. */
  customer: CustomerSignIn | null;
}

const base = os.$context<{ site: Site }>();

/**
 * A website procedure. It runs in the organisation's transaction with the
 * website row loaded (`context.website`); a change also needs a write key and
 * takes the website row for the transaction.
 */
const inSite = (change: boolean) =>
  base.middleware(({ context: { site }, next }) => {
    if (change && site.access !== 'write') {
      throw new ORPCError('FORBIDDEN', { message: 'This API key can only read' });
    }

    return withOrg(site.orgId, async (tx: Tx) => {
      const query = tx.select().from(websites).where(eq(websites.id, site.websiteId));
      const [website]: Website[] = await (change ? query.for('update') : query);

      if (!website) throw new ORPCError('UNAUTHORIZED', { message: 'Invalid API key' });

      return next({ context: { tx, website, customer: site.customer } });
    });
  });

export const siteReads = base.use(inSite(false));

/**
 * A website procedure that calls core. It runs outside any transaction, so a slow core call holds
 * no connection; it opens one only for what it reads (`context.site` names the organisation).
 */
export const siteCallsCore = base;

export const siteWrites = base.use(inSite(true));
