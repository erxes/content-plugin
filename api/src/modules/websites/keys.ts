import { createHash, randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { KEY_ACCESS } from '#/db/enums.ts';
import { websiteKeys } from '#/db/schema/websites.ts';
import type { Tx } from '#/db/client.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite } from '../access.ts';
import { Id } from '../inputs.ts';

/** Only a hash is kept, so a database leak gives no working key. */
export const hashKey = (key: string) => createHash('sha256').update(key).digest('hex');

/**
 * `content_website_keys` has no row-level security (a website request has no
 * organisation yet), so every member query here also names the organisation.
 */
const keyOf = async (tx: Tx, orgId: string, websiteId: string) => {
  const [row] = await tx
    .select({
      access: websiteKeys.access,
      preview: websiteKeys.preview,
      createdAt: websiteKeys.createdAt,
    })
    .from(websiteKeys)
    .where(and(eq(websiteKeys.organizationId, orgId), eq(websiteKeys.websiteId, websiteId)));

  return row ?? null;
};

const get = reads(PERMISSIONS.manage)
  .input(z.object({ websiteId: Id }))
  .handler(async ({ input, context: { tx, member } }) => {
    await openWebsite(tx, member, input.websiteId);

    return keyOf(tx, member.orgId, input.websiteId);
  });

/** The whole key is returned this once. Replacing it stops the old one at once. */
const replace = writes(PERMISSIONS.manage)
  .input(z.object({ websiteId: Id, access: z.enum(KEY_ACCESS).default('read') }))
  .handler(async ({ input, context: { tx, member } }) => {
    await openWebsite(tx, member, input.websiteId, { lock: true });

    const key = `ck_${randomBytes(32).toString('hex')}`;
    const preview = `${key.slice(0, 7)}…${key.slice(-4)}`;

    await tx
      .delete(websiteKeys)
      .where(
        and(
          eq(websiteKeys.organizationId, member.orgId),
          eq(websiteKeys.websiteId, input.websiteId),
        ),
      );
    await tx.insert(websiteKeys).values({
      keyHash: hashKey(key),
      organizationId: member.orgId,
      websiteId: input.websiteId,
      access: input.access,
      preview,
      createdBy: member.userId,
    });

    return { key, preview, access: input.access };
  });

const remove = writes(PERMISSIONS.manage)
  .input(z.object({ websiteId: Id }))
  .handler(async ({ input, context: { tx, member } }) => {
    await openWebsite(tx, member, input.websiteId, { lock: true });
    await tx
      .delete(websiteKeys)
      .where(
        and(
          eq(websiteKeys.organizationId, member.orgId),
          eq(websiteKeys.websiteId, input.websiteId),
        ),
      );

    return { websiteId: input.websiteId };
  });

export const keyProcedures = { get, replace, remove };
