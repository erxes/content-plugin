import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Input, Spinner, Textarea } from 'erxes-ui';
import { useState } from 'react';
import { useAccess } from '../lib/access.tsx';
import { useErrorToast } from '../lib/errors.ts';
import { languageName } from '../lib/format.ts';
import { useT } from '../lib/i18n.ts';
import type { Website } from '../lib/types.ts';
import { client, orpc } from '../orpc.ts';
import { Field } from './Field.tsx';
import { FormDialog } from './FormDialog.tsx';

type ObjectType = 'category' | 'tag' | 'page' | 'menu';

/** What each type calls its translated text; types without a second field have no `content`. */
const LABELS: Record<ObjectType, { title: string; content?: string }> = {
  category: { title: 'Name', content: 'Description' },
  tag: { title: 'Name' },
  page: { title: 'Name', content: 'Description' },
  menu: { title: 'Label' },
};

interface Text {
  title: string;
  content: string;
}

/** The saved translations, edits on top, and saving them all: cleared ones are deleted. */
const useTranslations = (objectType: ObjectType, objectId: string, onDone: () => void) => {
  const queryClient = useQueryClient();
  const target = { objectType, objectId };
  const existing = useQuery(orpc.translations.list.queryOptions({ input: target }));
  const [edits, setEdits] = useState<Record<string, Text>>({});
  const rowOf = (language: string) => existing.data?.find((row) => row.language === language);
  const save = useMutation({
    mutationFn: () =>
      Promise.all(
        Object.entries(edits).flatMap(([language, text]) => {
          const row = rowOf(language);

          if (text.title.trim() || text.content.trim()) {
            return [client.translations.upsert({ ...target, language, ...text })];
          }

          return row ? [client.translations.remove({ id: row.id })] : [];
        }),
      ),
    onError: useErrorToast(),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      onDone();
    },
  });

  return {
    loading: existing.isPending,
    textOf: (language: string): Text =>
      edits[language] ?? {
        title: rowOf(language)?.title ?? '',
        content: rowOf(language)?.content ?? '',
      },
    set: (language: string, text: Text) => setEdits({ ...edits, [language]: text }),
    save,
  };
};

const LanguageFields = ({
  language,
  labels,
  text,
  onChange,
}: {
  language: string;
  labels: { title: string; content?: string };
  text: Text;
  onChange: (text: Text) => void;
}) => {
  const t = useT();
  const id = `translation-${language}`;

  return (
    <fieldset className="flex flex-col gap-2 rounded-md border p-3">
      <legend className="px-1 text-sm font-medium">{t(languageName(language))}</legend>
      <Field id={`${id}-title`} label={labels.title}>
        <Input
          id={`${id}-title`}
          value={text.title}
          onChange={(event) => onChange({ ...text, title: event.target.value })}
        />
      </Field>
      {labels.content && (
        <Field id={`${id}-content`} label={labels.content}>
          <Textarea
            id={`${id}-content`}
            rows={3}
            value={text.content}
            onChange={(event) => onChange({ ...text, content: event.target.value })}
          />
        </Field>
      )}
    </fieldset>
  );
};

/** The object's text in each of the website's other languages the member writes in. */
export const TranslationsDialog = ({
  objectType,
  objectId,
  website,
  onClose,
}: {
  objectType: ObjectType;
  objectId: string;
  website: Website;
  onClose: () => void;
}) => {
  const t = useT();
  const { writesIn } = useAccess();
  const translations = useTranslations(objectType, objectId, onClose);
  const languages = website.languages.filter((code) => code !== website.language && writesIn(code));

  return (
    <FormDialog
      title="Translations"
      busy={translations.save.isPending}
      onSubmit={() => translations.save.mutate()}
      onClose={onClose}
    >
      {translations.loading && <Spinner />}
      {!languages.length && (
        <p className="text-sm text-muted-foreground">{t('No other language to write in.')}</p>
      )}
      {languages.map((language) => (
        <LanguageFields
          key={language}
          language={language}
          labels={LABELS[objectType]}
          text={translations.textOf(language)}
          onChange={(text) => translations.set(language, text)}
        />
      ))}
    </FormDialog>
  );
};
