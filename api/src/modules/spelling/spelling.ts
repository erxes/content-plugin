import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { spellingWords } from '#/db/schema/spelling-words.ts';
import { readsCore } from '#/orpc.ts';
import { openWebsite } from '../access.ts';
import { Id } from '../inputs.ts';
import { misspelled, suggestions } from './dictionary.ts';
import { Word } from './words.ts';

const lowerFirst = (word: string) => word.charAt(0).toLowerCase() + word.slice(1);

/**
 * The saved words that make `word` right: itself, without its capital, in lower case or as a name
 * when it is all capitals, and any of those before a hyphen (`ЮНЕСКО` for `ЮНЕСКО-гийн`).
 */
const savedForms = (word: string) => {
  const stem = word.slice(0, Math.max(0, word.lastIndexOf('-')));

  return [word, stem].filter(Boolean).flatMap((form) => {
    const lower = form.toLowerCase();

    return form === form.toUpperCase()
      ? [form, lower, form.charAt(0) + lower.slice(1)]
      : [form, lowerFirst(form)];
  });
};

/** The dictionary answers outside a transaction, so a check holds no database connection. */
const check = readsCore(PERMISSIONS.view)
  .route({
    summary:
      "Returns the misspelled ones among a text's Mongolian words, less the words added to the website; words in other alphabets are not checked",
  })
  .input(z.object({ websiteId: Id, words: z.array(Word).max(2000) }))
  .output(z.object({ misspelled: z.array(z.string()) }))
  .handler(async ({ input, context: { member } }) => {
    const unknown = await misspelled(input.words);

    return withOrg(member.orgId, async (tx) => {
      const website = await openWebsite(tx, member, input.websiteId);

      const saved = await tx
        .select({ word: spellingWords.word })
        .from(spellingWords)
        .where(
          and(
            eq(spellingWords.websiteId, website.id),
            inArray(spellingWords.word, unknown.flatMap(savedForms)),
          ),
        );

      const known = new Set(saved.map((row) => row.word));

      return {
        misspelled: unknown.filter((word) => !savedForms(word).some((form) => known.has(form))),
      };
    });
  });

const suggest = readsCore(PERMISSIONS.view)
  .route({ summary: 'Returns up to 5 Mongolian words nearest to a misspelled one, best first' })
  .input(z.object({ word: Word }))
  .output(z.object({ suggestions: z.array(z.string()) }))
  .handler(async ({ input }) => ({ suggestions: (await suggestions(input.word)).slice(0, 5) }));

export const spellingProcedures = { check, suggest };
