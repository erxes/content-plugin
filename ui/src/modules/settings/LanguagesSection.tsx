import { useWatch } from 'react-hook-form';
import { ChoiceField } from '~/components/FormFields.tsx';
import { PickField } from '~/components/ListFields.tsx';
import { FormGrid, FormCard } from '~/components/FormPage.tsx';
import { LANGUAGE_NAMES, languageName } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import { withDefault, type WebsiteSettingsValues } from './websiteSettings.ts';

/** The languages a website is written in; the default one is the posts themselves. */
export const LanguagesSection = () => {
  const t = useT();

  const [language, languages] = useWatch<WebsiteSettingsValues, ['language', 'languages']>({
    name: ['language', 'languages'],
  });

  const items = Object.keys(LANGUAGE_NAMES).map((value) => ({
    value,
    label: t(languageName(value)),
  }));

  return (
    <FormCard title="Languages" description="The languages posts are written in.">
      <FormGrid>
        <ChoiceField
          name="language"
          label="Default language"
          hint="Changing it makes the translations in that language the posts' own text."
          choices={withDefault(language, languages).map((value) => ({
            value,
            label: languageName(value),
          }))}
        />
        <PickField
          name="languages"
          label="Languages"
          items={items}
          placeholder="Pick languages"
          shown={(value) => withDefault(language, value)}
        />
      </FormGrid>
    </FormCard>
  );
};
