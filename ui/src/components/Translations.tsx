import { IconAlignLeft, IconLetterCase, IconLink, IconSearch } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Button, Spinner } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useAccess } from '~/lib/access.tsx';
import { type CustomFieldValue, groupFields, groupsFor } from '~/lib/customFields.ts';
import type { Owner } from '~/lib/fieldGroupRules.ts';
import { useFieldGroups } from '~/lib/useFieldGroups.ts';
import { useT } from '~/i18n/i18n.ts';
import type { Website } from '~/lib/types.ts';
import { orpc } from '~/orpc.ts';
import { DetailForm, Loaded, Muted } from './Panel.tsx';
import { RecordForm } from './RecordForm.tsx';
import { LanguageBox, LanguageFields, type TextField } from './translations/LanguageFields.tsx';
import {
  type ObjectType,
  type TranslationsState,
  useTranslations,
} from './translations/useTranslations.ts';

type Layout = 'panel' | 'page';

const SEO_FIELDS: TextField[] = [
  { key: 'seoTitle', label: 'SEO title', icon: IconSearch, hint: 'Left empty, it is the name.' },
  {
    key: 'seoDescription',
    label: 'SEO description',
    icon: IconSearch,
    rows: 2,
    hint: 'Left empty, it is the description.',
  },
];

const NAME: TextField = { key: 'title', label: 'Name', icon: IconLetterCase };

const SLUG: TextField = {
  key: 'slug',
  label: 'Slug',
  icon: IconLink,
  hint: "Left empty, the default language's address opens it too.",
};

const DESCRIPTION: TextField = {
  key: 'content',
  label: 'Description',
  icon: IconAlignLeft,
  rows: 3,
};

/** What each type has of its own in another language. */
const FIELDS: Record<ObjectType, TextField[]> = {
  category: [NAME, SLUG, DESCRIPTION, ...SEO_FIELDS],
  tag: [NAME, SLUG],
  page: [NAME, SLUG, DESCRIPTION, ...SEO_FIELDS],
  menu: [{ ...NAME, label: 'Label' }],
};

/** A record with custom fields: what its groups show on, and its own values. */
interface CustomOf {
  owner: Owner;
  base: CustomFieldValue[];
}

/**
 * The record's text in each of its website's other languages the member writes in: a tab of
 * its panel in core's side panel (`layout="panel"`, rows), or a card of the page editor
 * (`layout="page"`, labels above the fields). A record with custom fields (`custom`) has its
 * values per language too, starting as a copy of the default language's. Save writes them all;
 * a cleared language is deleted.
 */
export const Translations = ({
  objectType,
  objectId,
  websiteId,
  layout = 'panel',
  custom,
}: {
  objectType: ObjectType;
  objectId: string;
  websiteId: string;
  layout?: Layout;
  custom?: CustomOf;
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
          custom={custom}
        />
      )}
    </Loaded>
  );
};

/** The languages on a page: their boxes, then Discard and Save translations under them. */
const PageTranslations = ({
  translations,
  readOnly,
  note,
  children,
}: {
  translations: TranslationsState;
  readOnly: boolean;
  note: ReactNode;
  children: ReactNode;
}) => {
  const t = useT();

  return (
    <form action={translations.submit} className="flex flex-col gap-4">
      {note}
      <fieldset disabled={readOnly} className="flex flex-col gap-4">
        {children}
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
          <Button type="submit" disabled={translations.saving || !translations.dirty}>
            {translations.saving && <Spinner size="sm" />}
            {t('Save translations')}
          </Button>
        </div>
      )}
    </form>
  );
};

const TranslationsForm = ({
  objectType,
  objectId,
  website,
  layout,
  custom,
}: {
  objectType: ObjectType;
  objectId: string;
  website: Website;
  layout: Layout;
  custom?: CustomOf;
}) => {
  const { writesIn, can } = useAccess();
  const { groups: fieldGroups } = useFieldGroups(website.id);
  const groups = custom ? groupsFor(fieldGroups, custom.owner) : [];

  const translations = useTranslations(objectType, objectId, {
    shown: groupFields(groups),
    base: custom?.base ?? [],
  });

  const languages = website.languages.filter((code) => code !== website.language && writesIn(code));

  const fieldsOf = (language: string) => ({
    language,
    fields: FIELDS[objectType],
    text: translations.textOf(language),
    onChange: (text: Parameters<typeof translations.set>[1]) => translations.set(language, text),
    groups,
    errors: translations.errorsOf(language),
  });

  const note = groups.length > 0 && (
    <Muted
      inset={layout === 'panel'}
      text="This language's own values once saved: later changes in the default language don't reach them."
    />
  );

  if (translations.loading) return <Spinner area="lg" />;

  if (!languages.length)
    return <Muted inset={layout === 'panel'} text="No other language to write in." />;

  if (layout === 'page') {
    return (
      <PageTranslations translations={translations} readOnly={!can('website.manage')} note={note}>
        {languages.map((language) => (
          <LanguageBox key={language} {...fieldsOf(language)} />
        ))}
      </PageTranslations>
    );
  }

  return (
    <DetailForm>
      {note}
      <RecordForm
        busy={translations.saving}
        readOnly={!can('website.manage')}
        onSubmit={translations.submit}
        onCancel={translations.reset}
      >
        {languages.map((language) => (
          <LanguageFields key={language} {...fieldsOf(language)} />
        ))}
      </RecordForm>
    </DetailForm>
  );
};
