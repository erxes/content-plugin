import { createHash, randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { KEY_ACCESS } from '#/db/enums.ts';
import { websiteKeys } from '#/db/schema/websites.ts';
import type { Tx } from '#/db/client.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite } from '../access.ts';
import { Id } from '../inputs.ts';
import { publishKeyCreated, publishKeyDeleted } from './activity.ts';

/** Only a hash is kept, so a database leak gives no working key. */
export const hashKey = (key: string) => createHash('sha256').update(key).digest('hex');

const KEY = /^ck_([\w-]{1,100})_[0-9a-f]{64}$/u;

/** The organisation a key names; the hash decides whether the key is real. */
export const orgOfKey = (key: string) => KEY.exec(key)?.[1] ?? null;

const Key = createSelectSchema(websiteKeys);

const keyOf = async (tx: Tx, websiteId: string) => {
  const [row] = await tx
    .select({
      access: websiteKeys.access,
      preview: websiteKeys.preview,
      createdAt: websiteKeys.createdAt,
    })
    .from(websiteKeys)
    .where(eq(websiteKeys.websiteId, websiteId));

  return row ?? null;
};

const get = reads(PERMISSIONS.manage)
  .input(z.object({ websiteId: Id }))
  .output(Key.pick({ access: true, preview: true, createdAt: true }).nullable())
  .handler(async ({ input, context: { tx, member } }) => {
    await openWebsite(tx, member, input.websiteId);

    return keyOf(tx, input.websiteId);
  });

/** The whole key is returned this once. Replacing it stops the old one at once. */
const replace = writes(PERMISSIONS.manage)
  .input(z.object({ websiteId: Id, access: z.enum(KEY_ACCESS).default('read') }))
  .output(Key.pick({ preview: true, access: true }).extend({ key: z.string() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId, { lock: true });

    const key = `ck_${member.orgId}_${randomBytes(32).toString('hex')}`;
    const preview = `ck_…${key.slice(-4)}`;

    const replaced = await tx
      .delete(websiteKeys)
      .where(eq(websiteKeys.websiteId, input.websiteId))
      .returning({ websiteId: websiteKeys.websiteId });

    await tx.insert(websiteKeys).values({
      keyHash: hashKey(key),
      orgId: member.orgId,
      websiteId: input.websiteId,
      access: input.access,
      preview,
      createdBy: member.userId,
    });
    await publishKeyCreated(tx, member, website, input.access, replaced.length > 0);

    return { key, preview, access: input.access };
  });

const remove = writes(PERMISSIONS.manage)
  .input(z.object({ websiteId: Id }))
  .output(Key.pick({ websiteId: true }))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId, { lock: true });

    const [deleted] = await tx
      .delete(websiteKeys)
      .where(eq(websiteKeys.websiteId, input.websiteId))
      .returning({ access: websiteKeys.access });

    if (deleted) await publishKeyDeleted(tx, member, website, deleted.access);

    return { websiteId: input.websiteId };
  });

export const keyProcedures = { get, replace, remove };
