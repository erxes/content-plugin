import { Body, Excerpt } from '../body.ts';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import type { Translatable } from '#/db/enums.ts';
import { translations } from '#/db/schema/translations.ts';
import type { CustomFieldValue } from '#/db/schema/shapes.ts';
import { translationColumns } from '../outputs.ts';
import { translatedSlug } from '../slugs.ts';
import { inOrder } from '#/sequence.ts';

/** The columns a translation holds. */
export type TranslationField =
  | 'title'
  | 'content'
  | 'excerpt'
  | 'slug'
  | 'seoTitle'
  | 'seoDescription'
  | 'customFieldsData';

/** The search engine text every post, page and category has, under the same names in a translation. */
const SEO = [
  ['seoTitle', 'seoTitle'],
  ['seoDescription', 'seoDescription'],
] as const;

/** Which base column each translation column stands for, per kind of object. */
export const FIELD_MAP: Record<Translatable, readonly (readonly [string, TranslationField])[]> = {
  post: [
    ['title', 'title'],
    ['content', 'content'],
    ['excerpt', 'excerpt'],
    ['slug', 'slug'],
    ...SEO,
    ['customFieldsData', 'customFieldsData'],
  ],
  category: [
    ['name', 'title'],
    ['description', 'content'],
    ['slug', 'slug'],
    ...SEO,
    ['customFieldsData', 'customFieldsData'],
  ],
  tag: [
    ['name', 'title'],
    ['slug', 'slug'],
  ],
  page: [
    ['name', 'title'],
    ['description', 'content'],
    ['slug', 'slug'],
    ...SEO,
    ['customFieldsData', 'customFieldsData'],
  ],
  menu: [['label', 'title']],
};

export const CustomFieldsData = z
  .array(z.object({ field: z.string().min(1), value: z.unknown() }))
  .max(500)
  .transform((values): CustomFieldValue[] => values.map(({ field, value }) => ({ field, value })));

/** One language's version of an object, as a procedure takes it. */
export const TranslationInput = z.object({
  language: z.string().trim().min(2).max(20),
  title: z.string().max(1000).optional(),
  content: Body.optional(),
  excerpt: Excerpt.optional(),
  /** The object's address in this language; empty: the object's own. */
  slug: z.string().trim().max(200).optional(),
  seoTitle: z.string().max(1000).optional(),
  seoDescription: z.string().max(5000).optional(),
  customFieldsData: CustomFieldsData.optional(),
});

export type TranslationInput = z.infer<typeof TranslationInput>;

type Row = typeof translations.$inferSelect;

const hasValue = (value: unknown) =>
  Array.isArray(value)
    ? value.length > 0
    : typeof value === 'string'
      ? value.trim() !== ''
      : value != null;

/**
 * Left empty in a translation, these stay empty: the reader's language falls back to its own title
 * and excerpt, not to another language's search engine text.
 */
const OWN_FALLBACK = new Set<TranslationField>(['seoTitle', 'seoDescription']);

/** Overlays `language` on rows of `objectType`: their translations, read once. */
const translator = async (
  tx: Tx,
  objectType: Translatable,
  ids: string[],
  language: string,
  defaultLanguage: string,
) => {
  const found =
    language === defaultLanguage || !ids.length
      ? undefined
      : await tx
          .select()
          .from(translations)
          .where(
            and(
              eq(translations.objectType, objectType),
              eq(translations.language, language),
              inArray(translations.objectId, ids),
            ),
          );

  const byObject = new Map((found ?? []).map((row) => [row.objectId, row]));

  return <T extends { id: string }>(row: T): T & { translated: boolean } => {
    if (!found) return { ...row, translated: true };

    const translation = byObject.get(row.id);

    if (!translation) return { ...row, translated: false };

    const overlay = Object.fromEntries(
      FIELD_MAP[objectType]
        .filter(([, field]) => OWN_FALLBACK.has(field) || hasValue(translation[field]))
        .map(([base, field]) => [base, translation[field]]),
    );

    return { ...row, ...overlay, translated: true };
  };
};

/**
 * Each row in `language`: a translated column replaces the base one when it
 * has a value, and `translated` says whether the row has that language at all.
 * In the website's default language the rows come back as they are.
 */
export const inLanguage = async <T extends { id: string }>(
  tx: Tx,
  objectType: Translatable,
  rows: T[],
  language: string,
  defaultLanguage: string,
) =>
  rows.map(
    await translator(
      tx,
      objectType,
      rows.map((row) => row.id),
      language,
      defaultLanguage,
    ),
  );

/** One row in `language`, as `inLanguage` gives it. */
export const inLanguageOne = async <T extends { id: string }>(
  tx: Tx,
  objectType: Translatable,
  row: T,
  language: string,
  defaultLanguage: string,
) => (await translator(tx, objectType, [row.id], language, defaultLanguage))(row);

/**
 * Splits a change made in `language`: in the default language it all goes to
 * the base row; in another, the translatable columns go to that language's
 * translation and the rest to the base row.
 */
export const splitChange = <T extends Record<string, unknown>>(
  objectType: Translatable,
  change: T,
  language: string,
  defaultLanguage: string,
): { base: Partial<T>; translated: Omit<TranslationInput, 'language'> | null } => {
  if (language === defaultLanguage) return { base: change, translated: null };

  const map = new Map(FIELD_MAP[objectType]);
  const base: Partial<T> = { ...change };
  const translated: Partial<Record<TranslationField, unknown>> = {};

  for (const [key, field] of map) {
    if (key in change) {
      translated[field] = change[key];
      delete base[key];
    }
  }

  return { base, translated: TranslationInput.omit({ language: true }).parse(translated) };
};

interface Target {
  orgId: string;
  websiteId: string;
  objectType: Translatable;
  objectId: string;
}

/** Creates or changes one language's translation; columns left out keep their value. */
export const upsertTranslation = async (
  tx: Tx,
  target: Target,
  { language, slug: asked, ...text }: TranslationInput,
): Promise<Row> => {
  const { objectType } = target;

  const slug =
    asked === undefined || objectType === 'menu'
      ? undefined
      : await translatedSlug(tx, { ...target, objectType, language }, asked);

  const fields = { ...text, slug };

  const [row] = await tx
    .insert(translations)
    .values({ ...target, language, ...fields })
    .onConflictDoUpdate({
      target: [
        translations.orgId,
        translations.objectType,
        translations.objectId,
        translations.language,
      ],
      set: { ...fields, updatedAt: new Date() },
    })
    .returning();

  if (!row) throw new Error('The translation upsert returned no row');

  return row;
};

/** Saves the given languages, skipping the website's default (its text is the base row). */
export const saveTranslations = async (
  tx: Tx,
  target: Target,
  inputs: TranslationInput[],
  defaultLanguage: string,
) => {
  // One at a time: each language sets only the fields it brings.
  await inOrder(
    inputs.filter((input) => input.language !== defaultLanguage),
    (input) => upsertTranslation(tx, target, input),
  );
};

export const removeTranslations = (tx: Tx, objectType: Translatable, objectIds: string[]) =>
  tx
    .delete(translations)
    .where(and(eq(translations.objectType, objectType), inArray(translations.objectId, objectIds)));

export const translationsOf = (tx: Tx, objectType: Translatable, objectId: string) =>
  tx
    .select(translationColumns)
    .from(translations)
    .where(and(eq(translations.objectType, objectType), eq(translations.objectId, objectId)))
    .orderBy(translations.language);
