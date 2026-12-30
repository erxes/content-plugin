import { z } from 'zod';
import { AttachmentSchema } from './files.ts';

/** Keywords typed with commas between them, each once, without the empty ones. */
export const keywordsOf = (typed: string) => [
  ...new Set(
    typed
      .split(',')
      .map((word) => word.trim())
      .filter(Boolean),
  ),
];

/** The search fields of a page's form; the keywords as typed, separated by commas. */
export const SeoSchema = {
  seoTitle: z.string(),
  seoDescription: z.string(),
  seoKeywords: z.string(),
  seoImage: AttachmentSchema.nullable(),
};
