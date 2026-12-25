import { text, unique } from 'drizzle-orm/pg-core';
import { createdAt, id, orgId, websiteId } from '../columns.ts';
import { table } from '../table.ts';
import { websiteRef } from './website-ref.ts';

/** Words a website's writers use that the Mongolian dictionary lacks, such as names and brands. */
export const spellingWords = table(
  'spelling_words',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    word: text().notNull(),
    /** Core's team member who added it. */
    createdBy: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    websiteRef('content_spelling_words_website_fkey', t),
    unique('content_spelling_words_key').on(t.orgId, t.websiteId, t.word),
  ],
);
