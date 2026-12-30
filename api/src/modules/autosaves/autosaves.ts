import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, desc, eq, isNull, lt, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { LOCKABLE, type Lockable } from '#/db/enums.ts';
import { autosaves } from '#/db/schema/autosaves.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite, requireAny } from '../access.ts';
import { Id, Language } from '../inputs.ts';
import { openPage } from '../pages/pages.ts';
import { openPost } from '../posts/open.ts';

/** Days unsaved text waits for its writer to come back. */
const KEPT_DAYS = 30;

/** As much as a post's body and its fields may hold. */
const MAX_LENGTH = 3_000_000;

const Data = z
  .record(z.string(), z.unknown())
  .refine((data) => JSON.stringify(data).length <= MAX_LENGTH, 'Too long to keep');

const Autosave = createSelectSchema(autosaves, { data: Data }).pick({
  key: true,
  data: true,
  updatedAt: true,
});

/** The editor asked about: a post's or page's, or with no `objectId` a new one's. */
const Target = z.object({
  websiteId: Id,
  objectType: z.enum(LOCKABLE),
  objectId: Id.nullable(),
  language: Language,
});

/** Refuses an editor the member can't open: a website, post or page that isn't theirs to work on. */
const openEditor = async (
  tx: Tx,
  member: PluginMember,
  {
    websiteId,
    objectType,
    objectId,
  }: { websiteId: string; objectType: Lockable; objectId: string | null },
) => {
  await openWebsite(tx, member, websiteId);

  if (objectType === 'page') requireAny(member, PERMISSIONS.manage);

  if (!objectId) return;

  const found =
    objectType === 'post'
      ? (await openPost(tx, member, objectId)).post
      : await openPage(tx, objectId);

  if (found.websiteId !== websiteId) {
    throw new ORPCError('NOT_FOUND', { message: `No such ${objectType} on this website` });
  }
};

const mine = (member: PluginMember, objectType: Lockable, language: string) =>
  and(
    eq(autosaves.userId, member.userId),
    eq(autosaves.objectType, objectType),
    eq(autosaves.language, language),
  );

/** What the member last typed there and has not saved, or null. */
const get = reads(PERMISSIONS.view)
  .route({
    summary:
      "Returns what the member typed in a post's or page's editor and has not saved, or null; without `objectId`, in a new one's",
  })
  .input(Target)
  .output(Autosave.nullable())
  .handler(async ({ input, context: { tx, member } }) => {
    await openEditor(tx, member, input);

    const [found] = await tx
      .select({ key: autosaves.key, data: autosaves.data, updatedAt: autosaves.updatedAt })
      .from(autosaves)
      .where(
        and(
          mine(member, input.objectType, input.language),
          eq(autosaves.websiteId, input.websiteId),
          input.objectId ? eq(autosaves.objectId, input.objectId) : isNull(autosaves.objectId),
        ),
      )
      .orderBy(desc(autosaves.updatedAt))
      .limit(1);

    return found ?? null;
  });

const save = writes(PERMISSIONS.view)
  .route({
    summary:
      "Keeps what the member typed in a post's or page's editor without saving it: nothing on the website changes",
  })
  .input(
    Target.extend({
      /** A new post's or page's own key, so two open at once stay apart; ignored with `objectId`. */
      key: Id,
      data: Data,
    }),
  )
  .output(Autosave.pick({ updatedAt: true }))
  .handler(async ({ input, context: { tx, member } }) => {
    await openEditor(tx, member, input);

    const updatedAt = new Date();

    await tx
      .insert(autosaves)
      .values({
        ...input,
        key: input.objectId ?? input.key,
        orgId: member.orgId,
        userId: member.userId,
        updatedAt,
      })
      .onConflictDoUpdate({
        target: [
          autosaves.orgId,
          autosaves.userId,
          autosaves.objectType,
          autosaves.key,
          autosaves.language,
        ],
        set: { data: input.data, updatedAt },
      });

    return { updatedAt };
  });

const discard = writes(PERMISSIONS.view)
  .route({ summary: 'Forgets what the member typed in an editor, once it is saved or not wanted' })
  .input(z.object({ objectType: z.enum(LOCKABLE), key: Id, language: Language }))
  .output(z.object({ discarded: z.boolean() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const gone = await tx
      .delete(autosaves)
      .where(and(mine(member, input.objectType, input.language), eq(autosaves.key, input.key)))
      .returning({ key: autosaves.key });

    return { discarded: gone.length > 0 };
  });

/** Deletes unsaved text nobody came back to in `KEPT_DAYS`, for core's daily job. */
export const removeOldAutosaves = async (tx: Tx) => {
  await tx
    .delete(autosaves)
    .where(lt(autosaves.updatedAt, sql`now() - make_interval(days => ${KEPT_DAYS})`));
};

export const autosaveProcedures = { get, save, discard };
