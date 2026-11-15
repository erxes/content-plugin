import { IconLanguage, IconStar } from '@tabler/icons-react';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { PageSection } from '~/components/ContentPage.tsx';
import { FormRow } from '~/components/FormSheet.tsx';
import { MultiPick } from '~/components/MultiPick.tsx';
import { LANGUAGE_NAMES, languageName } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import type { SettingsForm } from './useSettingsDraft.ts';

/** The languages a website is written in; the default one is the posts themselves. */
export const LanguagesSection = ({ form }: { form: SettingsForm }) => {
  const t = useT();
  const items = Object.keys(LANGUAGE_NAMES).map((value) => ({
    value,
    label: t(languageName(value)),
  }));

  return (
    <PageSection title={t('Languages')}>
      <FormRow
        label="Default language"
        icon={IconStar}
        hint="Changing it makes the translations in that language the posts' own text."
      >
        <ChoiceSelect
          label="Default language"
          value={form.draft.language}
          choices={form.languages.map((value) => ({ value, label: languageName(value) }))}
          onChange={(language) => form.set({ language })}
        />
      </FormRow>
      <FormRow id="website-languages" label="Languages" icon={IconLanguage}>
        <MultiPick
          id="website-languages"
          items={items}
          value={form.languages}
          onChange={(languages) => form.set({ languages })}
          placeholder="Pick languages"
        />
      </FormRow>
    </PageSection>
  );
};
