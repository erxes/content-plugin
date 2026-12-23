import { z } from 'zod';

/**
 * Characters that browsers draw as boxes. Text pasted from Word or a PDF keeps U+FFFC where an
 * image or object was, U+FFFD where a character was lost, and stray control characters.
 * Migration 0042 removes the same set from stored bodies.
 */
const BOX = '[\\uFFFC\\uFFFD\\u0001-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F]';

/** A paragraph or div that holds nothing but those characters, spaces and line breaks. */
const FILLER = `(?:\\s|&nbsp;|<br\\s*/?>|</?span[^>]*>|${BOX})*`;
const BOX_BLOCK = new RegExp(`<(p|div)(?:\\s[^>]*)?>${FILLER}${BOX}${FILLER}</\\1>`, 'giu');
const BOX_CHAR = new RegExp(BOX, 'gu');

/** Removes box characters from a body, and the paragraphs that held only them. */
const cleanBody = (html: string) => html.replace(BOX_BLOCK, '').replace(BOX_CHAR, '');

/** A post's, page's or translation's body as a procedure takes it. */
export const Body = z.string().max(2_000_000).transform(cleanBody);
