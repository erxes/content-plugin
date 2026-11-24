import type { PluginMember } from '@erxes/plugin-sdk';
import { createRouterClient } from '@orpc/server';
import { sql } from 'drizzle-orm';
import { withOrg } from '#/db/client.ts';
import { manifest } from '#/core.ts';
import { router } from '#/router.ts';

/** Every content permission, as a full role holds them. */
export const ALL_PERMISSIONS = manifest.permissions.map((item) => item.action);

interface As {
  permissions?: string[];
  userId?: string;
  role?: string;
}

/** The typed client the UI uses, served in-process as this member. */
export const clientAs = (
  orgId: string,
  { permissions = ALL_PERMISSIONS, userId = `user-${orgId}`, role = 'member' }: As = {},
) => {
  const member: PluginMember = {
    userId,
    orgId,
    role,
    permissions,
    can: (action) => permissions.includes(action),
    tier: 'pro',
    access: 'full',
    saas: false,
    bundles: [],
    canChange: () => true,
  };

  return createRouterClient(router, { context: { member } });
};

/** A unique organisation id per test, so tests in one file never see each other's rows. */
export const newOrg = () => `org-${crypto.randomUUID()}`;

/** What the plugin published through core_publish_event in an organisation, oldest first. */
export const eventsOf = async (orgId: string) => {
  const result = await withOrg(orgId, (tx) =>
    tx.execute<{
      type: string;
      payload: Record<string, unknown>;
      summary: string | null;
      link: string | null;
      actorUserId: string | null;
      subjectType: string | null;
      subjectId: string | null;
      entityType: string | null;
      entityId: string | null;
      dedupeKey: string | null;
    }>(
      sql`select type, payload, summary, link, actor_user_id as "actorUserId",
        subject_type as "subjectType", subject_id as "subjectId", entity_type as "entityType",
        entity_id as "entityId", dedupe_key as "dedupeKey" from test_core_events order by id`,
    ),
  );

  return result.rows;
};

/** The jobs the plugin queued with core in an organisation, oldest first. */
export const jobsOf = async (orgId: string) => {
  const result = await withOrg(orgId, (tx) =>
    tx.execute<{ name: string; payload: Record<string, unknown>; runAt: string | null }>(
      sql`select name, payload, run_at as "runAt" from test_core_jobs order by id`,
    ),
  );

  return result.rows.map((row) => ({
    ...row,
    runAt: row.runAt ? new Date(row.runAt).toISOString() : null,
  }));
};

/**
 * A member, `ann`, with a website in English and Mongolian; `since()` gives the events published
 * after the website's own.
 */
export const websiteWithEvents = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'ann' });
  const site = await admin.websites.create({ name: 'Blog', languages: ['en', 'mn'] });
  const skip = (await eventsOf(orgId)).length;
  const since = async () => (await eventsOf(orgId)).slice(skip);

  return { orgId, admin, site, since };
};

/**
 * A token of the website's portal, as its server gets one from core, after a member puts the
 * website on a new portal: with `test/portals.ts` standing in for core, `<org id>|<portal id>`.
 */
export const portalTokenOf = async (orgId: string, websiteId: string) => {
  const { portalId } = await clientAs(orgId).websites.setPortal({
    id: websiteId,
    portal: { kind: 'new', name: 'Portal', origins: [] },
  });

  return `${orgId}|${portalId}`;
};
