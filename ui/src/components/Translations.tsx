import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconAlignLeft, IconLetterCase } from '@tabler/icons-react';
import { Button, Input, Label, Spinner, Textarea } from 'erxes-ui';
import { type ReactNode, useState } from 'react';
import { useAccess } from '~/lib/access.tsx';
import { useErrorToast } from '~/lib/errors.ts';
import { languageName } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import type { Website } from '~/lib/types.ts';
import { client, orpc } from '~/orpc.ts';
import { FormGrid } from './FormPage.tsx';
import { FormRow, FormSection } from './FormRow.tsx';
import { Loaded, Muted } from './Panel.tsx';
import { RecordForm } from './RecordForm.tsx';

type ObjectType = 'category' | 'tag' | 'page' | 'menu';

type Layout = 'panel' | 'page';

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
const useTranslations = (objectType: ObjectType, objectId: string) => {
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
      setEdits({});
      await queryClient.invalidateQueries();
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
    dirty: Object.keys(edits).length > 0,
    reset: () => setEdits({}),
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
    <FormSection title={t(languageName(language))}>
      <FormRow id={`${id}-title`} label={labels.title} icon={IconLetterCase}>
        <Input
          id={`${id}-title`}
          value={text.title}
          onChange={(event) => onChange({ ...text, title: event.target.value })}
        />
      </FormRow>
      {labels.content && (
        <FormRow id={`${id}-content`} label={labels.content} icon={IconAlignLeft}>
          <Textarea
            id={`${id}-content`}
            rows={3}
            value={text.content}
            onChange={(event) => onChange({ ...text, content: event.target.value })}
          />
        </FormRow>
      )}
    </FormSection>
  );
};

/** A field as a page draws it: its label above it. */
const PageField = ({ id, label, children }: { id: string; label: string; children: ReactNode }) => {
  const t = useT();

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{t(label)}</Label>
      {children}
    </div>
  );
};

/** One language on a page: its name as a heading, then its fields with labels above them. */
const LanguageBox = ({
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

  const title = (
    <PageField id={`${id}-title`} label={labels.title}>
      <Input
        id={`${id}-title`}
        value={text.title}
        onChange={(event) => onChange({ ...text, title: event.target.value })}
      />
    </PageField>
  );

  return (
    <div className="space-y-4 rounded-md border p-4">
      <h3 className="text-sm font-medium">{t(languageName(language))}</h3>
      {labels.content ? (
        <FormGrid>
          {title}
          <PageField id={`${id}-content`} label={labels.content}>
            <Textarea
              id={`${id}-content`}
              rows={3}
              value={text.content}
              onChange={(event) => onChange({ ...text, content: event.target.value })}
            />
          </PageField>
        </FormGrid>
      ) : (
        title
      )}
    </div>
  );
};

/**
 * The record's text in each of its website's other languages the member writes in: a tab of
 * its panel in core's side panel (`layout="panel"`, rows), or a card of the page editor
 * (`layout="page"`, labels above the fields). Save writes them all; a cleared language is
 * deleted.
 */
export const Translations = ({
  objectType,
  objectId,
  websiteId,
  layout = 'panel',
}: {
  objectType: ObjectType;
  objectId: string;
  websiteId: string;
  layout?: Layout;
}) => {
  const website = useQuery(orpc.websites.get.queryOptions({ input: { id: websiteId } }));

  return (
    <Loaded query={website}>
      {(loaded) => (
        <TranslationsForm
          objectType={objectType}
          objectId={objectId}
          website={loaded}
          layout={layout}
        />
      )}
    </Loaded>
  );
};

const TranslationsForm = ({
  objectType,
  objectId,
  website,
  layout,
}: {
  objectType: ObjectType;
  objectId: string;
  website: Website;
  layout: Layout;
}) => {
  const t = useT();
  const { writesIn, can } = useAccess();
  const translations = useTranslations(objectType, objectId);
  const languages = website.languages.filter((code) => code !== website.language && writesIn(code));

  if (translations.loading) return <Spinner area="lg" />;

  if (!languages.length)
    return <Muted inset={layout === 'panel'} text="No other language to write in." />;

  if (layout === 'page') {
    const readOnly = !can('website.manage');

    return (
      <form action={() => translations.save.mutate()} className="flex flex-col gap-4">
        <fieldset disabled={readOnly} className="flex flex-col gap-4">
          {languages.map((language) => (
            <LanguageBox
              key={language}
              language={language}
              labels={LABELS[objectType]}
              text={translations.textOf(language)}
              onChange={(text) => translations.set(language, text)}
            />
          ))}
        </fieldset>
        {!readOnly && (
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={!translations.dirty}
              onClick={translations.reset}
            >
              {t('Discard')}
            </Button>
            <Button type="submit" disabled={translations.save.isPending || !translations.dirty}>
              {translations.save.isPending && <Spinner size="sm" />}
              {t('Save translations')}
            </Button>
          </div>
        )}
      </form>
    );
  }

  return (
    <div className="p-3">
      <RecordForm
        busy={translations.save.isPending}
        readOnly={!can('website.manage')}
        onSubmit={() => translations.save.mutate()}
        onCancel={translations.reset}
      >
        {languages.map((language) => (
          <LanguageFields
            key={language}
            language={language}
            labels={LABELS[objectType]}
            text={translations.textOf(language)}
            onChange={(text) => translations.set(language, text)}
          />
        ))}
      </RecordForm>
    </div>
  );
};
