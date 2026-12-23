import { z } from 'zod';

/**
 * Characters that browsers draw as boxes. The editor (BlockNote) writes U+FFFC into each empty
 * paragraph of the HTML it saves, and text pasted from Word or a PDF keeps U+FFFC where an
 * image was, U+FFFD where a character was lost, and stray control characters.
 * Migration 0042 cleans stored bodies with the same patterns.
 */
const BOX = '[\\uFFFC\\uFFFD\\u0001-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F]';

/** Spaces, spelled out: JavaScript's `\s` and Postgres's differ. */
const SPACE = '[ \\t\\n\\r\\u00A0]';

/** What a blank paragraph holds besides box characters: spaces, line breaks and empty spans. */
const GAP = `(?:${SPACE}|&nbsp;|<br${SPACE}*/?>|</?span[^<>]*>)`;

/** A paragraph or div that holds only box characters and gaps: a blank line. */
const BOX_BLOCK = new RegExp(
  `(<(p|div)(?:${SPACE}[^<>]*)?>)${GAP}*${BOX}(?:${GAP}|${BOX})*</\\2>`,
  'giu',
);

const BOX_CHAR = new RegExp(BOX, 'gu');

/** Removes box characters from a body; a paragraph that held only them stays a blank line. */
const cleanBody = (html: string) => html.replace(BOX_BLOCK, '$1<br></$2>').replace(BOX_CHAR, '');

/** A post's, page's or translation's body as a procedure takes it. */
export const Body = z.string().max(2_000_000).transform(cleanBody);

/** A post's or translation's excerpt, plain text, as a procedure takes it. */
export const Excerpt = z
  .string()
  .max(5000)
  .transform((text) => text.replace(BOX_CHAR, ''));
