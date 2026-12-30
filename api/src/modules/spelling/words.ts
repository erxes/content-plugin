import type { PluginMember } from '@erxes/plugin-sdk';
import { escapeLike } from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, asc, count, eq, ilike, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { spellingWords } from '#/db/schema/spelling-words.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite, requireAny } from '../access.ts';
import { recordActivity } from '../activity-log/record.ts';
import { Id, Paging } from '../inputs.ts';
import { columnsOf, Removed } from '../outputs.ts';

const columns = columnsOf(spellingWords);

const SpellingWord = createSelectSchema(spellingWords).omit({ orgId: true });

/** One word, its letters composed as the dictionary has them (`й`, not `и` and a breve). */
export const Word = z.string().trim().normalize('NFC').min(1).max(100).regex(/^\S+$/u, 'One word');

/** Whoever writes or edits posts or pages keeps the website's words. */
const requireWriter = (member: PluginMember) =>
  requireAny(
    member,
    PERMISSIONS.publish,
    PERMISSIONS.submit,
    PERMISSIONS.edit,
    PERMISSIONS.approve,
    PERMISSIONS.manage,
  );

const list = reads(PERMISSIONS.view)
  .route({
    summary: 'Lists the words added to a website for its spell check, in order, a page at a time',
  })
  .input(Paging.extend({ websiteId: Id, search: z.string().trim().max(100).optional() }))
  .output(z.object({ words: z.array(SpellingWord), totalCount: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);

    const where = and(
      eq(spellingWords.websiteId, website.id),
      input.search ? ilike(spellingWords.word, `%${escapeLike(input.search)}%`) : undefined,
    );

    const words = await tx
      .select(columns)
      .from(spellingWords)
      .where(where)
      .orderBy(asc(spellingWords.word))
      .limit(input.perPage)
      .offset((input.page - 1) * input.perPage);

    const [total] = await tx.select({ value: count() }).from(spellingWords).where(where);

    return { words, totalCount: total?.value ?? 0 };
  });

/** The word as the activity log names it. */
const objectOf = ({ id, websiteId, word }: z.infer<typeof SpellingWord>) => ({
  websiteId,
  objectType: 'spellingWord' as const,
  objectId: id,
  objectName: word,
});

const create = writes(PERMISSIONS.view)
  .route({
    summary:
      'Adds a word to a website, so its spell check accepts it for every writer; adding it again returns the first',
  })
  .input(z.object({ websiteId: Id, word: Word }))
  .output(SpellingWord)
  .handler(async ({ input, context: { tx, member } }) => {
    requireWriter(member);

    const website = await openWebsite(tx, member, input.websiteId);

    const [added] = await tx
      .insert(spellingWords)
      .values({
        orgId: website.orgId,
        websiteId: website.id,
        word: input.word,
        createdBy: member.userId,
      })
      // Changes nothing, but returns the row already there.
      .onConflictDoUpdate({
        target: [spellingWords.orgId, spellingWords.websiteId, spellingWords.word],
        set: { word: input.word },
      })
      // Postgres sets `xmax` on a row it updated instead of inserting.
      .returning({ ...columns, isNew: sql<boolean>`xmax = 0` });

    if (!added) throw new ORPCError('INTERNAL_SERVER_ERROR');

    const { isNew, ...word } = added;

    if (isNew) await recordActivity(tx, member, [{ ...objectOf(word), action: 'created' }]);

    return word;
  });

const remove = writes(PERMISSIONS.view)
  .route({ summary: 'Removes a word added to a website: its spell check marks it again' })
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    requireWriter(member);

    const [word] = await tx
      .select(columns)
      .from(spellingWords)
      .where(eq(spellingWords.id, input.id));

    if (!word) throw new ORPCError('NOT_FOUND', { message: 'No such word' });

    await openWebsite(tx, member, word.websiteId);
    await tx.delete(spellingWords).where(eq(spellingWords.id, word.id));
    await recordActivity(tx, member, [{ ...objectOf(word), action: 'deleted' }]);

    return { id: word.id };
  });

export const spellingWordProcedures = { list, create, remove };
