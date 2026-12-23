import { Body, Excerpt } from '../body.ts';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import type { Translatable } from '#/db/enums.ts';
import { translations } from '#/db/schema/translations.ts';
import type { CustomFieldValue } from '#/db/schema/shapes.ts';
import { translationColumns } from '../outputs.ts';
import { inOrder } from '#/sequence.ts';

/** The columns a translation holds. */
export type TranslationField = 'title' | 'content' | 'excerpt' | 'customFieldsData';

/** Which base column each translation column stands for, per kind of object. */
export const FIELD_MAP: Record<Translatable, readonly (readonly [string, TranslationField])[]> = {
  post: [
    ['title', 'title'],
    ['content', 'content'],
    ['excerpt', 'excerpt'],
    ['customFieldsData', 'customFieldsData'],
  ],
  category: [
    ['name', 'title'],
    ['description', 'content'],
    ['customFieldsData', 'customFieldsData'],
  ],
  tag: [['name', 'title']],
  page: [
    ['name', 'title'],
    ['description', 'content'],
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

/** Overlays `language` on rows of `objectType`: their translations, read once. */
const translator = async (
  tx: Tx,
  objectType: Translatable,
  ids: string[],
  language: string,
  defaultLanguage: string,
  summary = false,
) => {
  const where = and(
    eq(translations.objectType, objectType),
    eq(translations.language, language),
    inArray(translations.objectId, ids),
  );

  // A summary row has no body or custom fields to overlay, so neither is read.
  const read = (): Promise<Partial<Row>[]> =>
    summary
      ? tx
          .select({
            objectId: translations.objectId,
            title: translations.title,
            excerpt: translations.excerpt,
          })
          .from(translations)
          .where(where)
      : tx.select().from(translations).where(where);

  const found = language === defaultLanguage || !ids.length ? undefined : await read();

  const byObject = new Map((found ?? []).map((row) => [row.objectId, row]));

  return <T extends { id: string }>(row: T): T & { translated: boolean } => {
    if (!found) return { ...row, translated: true };

    const translation = byObject.get(row.id);

    if (!translation) return { ...row, translated: false };

    const overlay = Object.fromEntries(
      FIELD_MAP[objectType]
        .filter(([, field]) => hasValue(translation[field]))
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

/** `inLanguage` for rows without a body or custom fields: it overlays only their words. */
export const summariesInLanguage = async <T extends { id: string }>(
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
      true,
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
  { language, ...fields }: TranslationInput,
): Promise<Row> => {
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
