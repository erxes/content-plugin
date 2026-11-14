import { useState } from 'react';
import { CheckList } from '../../components/CheckList.tsx';
import { ChoiceSelect } from '../../components/ChoiceSelect.tsx';
import { PageSection } from '../../components/ContentPage.tsx';
import { Field } from '../../components/Field.tsx';
import { LANGUAGE_NAMES, languageName } from '../../lib/format.ts';
import { useT } from '../../lib/i18n.ts';
import type { Website } from '../../lib/types.ts';
import { SaveFooter } from './SaveFooter.tsx';
import { useSaveWebsite } from './useSaveWebsite.ts';

const LANGUAGES = Object.keys(LANGUAGE_NAMES).map((id) => ({ id, name: languageName(id) }));

/** The languages a website is written in; the default one is the posts themselves. */
export const LanguagesSection = ({ website }: { website: Website }) => {
  const t = useT();
  const save = useSaveWebsite();
  const [language, setLanguage] = useState(website.language);
  const [languages, setLanguages] = useState(website.languages);
  const chosen = languages.includes(language) ? languages : [language, ...languages];

  return (
    <PageSection title={t('Languages')}>
      <form action={() => save.mutate({ id: website.id, language, languages: chosen })}>
        <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
          <Field
            label="Default language"
            description="Changing it makes the translations in that language the posts' own text."
          >
            <ChoiceSelect
              label="Default language"
              value={language}
              choices={chosen.map((value) => ({ value, label: languageName(value) }))}
              onChange={setLanguage}
            />
          </Field>
          <Field label="Languages">
            <CheckList
              id="website-languages"
              items={LANGUAGES}
              value={chosen}
              onChange={setLanguages}
            />
          </Field>
        </div>
        <SaveFooter busy={save.isPending} />
      </form>
    </PageSection>
  );
};
