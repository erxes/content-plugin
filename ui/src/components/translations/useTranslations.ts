import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from 'erxes-ui';
import { useState } from 'react';
import {
  type CustomFieldValue,
  type CustomValues,
  customFieldsDataOf,
  customProblems,
  type Field,
  languageValues,
  sameValues,
} from '~/lib/customFields.ts';
import { useErrorToast } from '~/lib/errors.ts';
import type { Outputs } from '~/lib/types.ts';
import { client, orpc } from '~/orpc.ts';
import { useT } from '~/i18n/i18n.ts';

export type ObjectType = 'category' | 'tag' | 'page' | 'menu';

/** The texts a record can have per language, as the API names them. */
const TEXT_KEYS = ['title', 'content', 'slug', 'seoTitle', 'seoDescription'] as const;

export type TextKey = (typeof TEXT_KEYS)[number];

/** One language's text, and its custom values where the record has custom fields. */
export interface Text extends Record<TextKey, string> {
  custom: CustomValues;
}

/** The record's custom fields that show, and its own values, which other languages start from. */
export interface CustomSpec {
  shown: Field[];
  base: CustomFieldValue[];
}

type Row = Outputs['translations']['list'][number];

/** What one language saves: its text, and its whole set of custom values once one changed. */
const changeOf = (
  { custom: ownValues, ...text }: Text,
  start: Text,
  row: Row | undefined,
  custom: CustomSpec,
) => {
  if (sameValues(custom.shown, ownValues, start.custom)) {
    return { text, values: row?.customFieldsData };
  }

  const own = row?.customFieldsData ?? [];
  const values = customFieldsDataOf(own.length ? own : custom.base, custom.shown, ownValues);

  return { text: { ...text, customFieldsData: values }, values };
};

/**
 * The saved translations, edits on top, and saving them all. A language left with no text and
 * no custom values is deleted; custom values are checked first, and their problems kept by
 * language and field.
 */
export const useTranslations = (
  objectType: ObjectType,
  objectId: string,
  custom: CustomSpec = { shown: [], base: [] },
) => {
  const t = useT();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const target = { objectType, objectId };
  const existing = useQuery(orpc.translations.list.queryOptions({ input: target }));
  const [edits, setEdits] = useState<Record<string, Text>>({});
  const [errors, setErrors] = useState<Record<string, Record<string, string>>>({});
  const rowOf = (language: string) => existing.data?.find((row) => row.language === language);

  const savedOf = (language: string): Text => ({
    title: rowOf(language)?.title ?? '',
    content: rowOf(language)?.content ?? '',
    slug: rowOf(language)?.slug ?? '',
    seoTitle: rowOf(language)?.seoTitle ?? '',
    seoDescription: rowOf(language)?.seoDescription ?? '',
    custom: languageValues(rowOf(language)?.customFieldsData ?? [], custom.base),
  });

  const saveOne = (language: string, text: Text) => {
    const row = rowOf(language);
    const change = changeOf(text, savedOf(language), row, custom);
    const empty = TEXT_KEYS.every((key) => !text[key].trim()) && !change.values?.length;

    if (!empty) return [client.translations.upsert({ ...target, language, ...change.text })];

    return row ? [client.translations.remove({ id: row.id })] : [];
  };

  const save = useMutation({
    mutationFn: () =>
      Promise.all(Object.entries(edits).flatMap(([lang, text]) => saveOne(lang, text))),
    onError: useErrorToast(),
    onSuccess: async () => {
      toast({ title: t('Saved') });
      setEdits({});
      await queryClient.invalidateQueries();
    },
  });

  return {
    loading: existing.isPending,
    textOf: (language: string): Text => edits[language] ?? savedOf(language),
    errorsOf: (language: string) => errors[language] ?? {},
    set: (language: string, text: Text) => setEdits({ ...edits, [language]: text }),
    dirty: Object.keys(edits).length > 0,
    reset: () => {
      setEdits({});
      setErrors({});
    },
    /** Saves every edited language, or shows what is wrong and saves none. */
    submit: () => {
      const found = Object.fromEntries(
        Object.entries(edits).map(([language, text]) => [
          language,
          // Values copied from the default language and left alone are not this language's yet.
          sameValues(custom.shown, text.custom, savedOf(language).custom)
            ? {}
            : customProblems(custom.shown, text.custom),
        ]),
      );

      setErrors(found);

      if (Object.values(found).every((problems) => Object.keys(problems).length === 0)) {
        save.mutate();
      }
    },
    saving: save.isPending,
  };
};

export type TranslationsState = ReturnType<typeof useTranslations>;
