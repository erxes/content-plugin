import { useWatch } from 'react-hook-form';
import { ChoiceField, SwitchField, TextInputField } from '~/components/FormFields.tsx';
import { PickField } from '~/components/ListFields.tsx';
import { FormGrid, FormCard } from '~/components/FormPage.tsx';
import { LANGUAGE_NAMES, languageName } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import { withDefault, type WebsiteSettingsValues } from './websiteSettings.ts';

/**
 * Each language's name in post addresses, for a `{language}` in the post address prefix, where the
 * site's addresses don't use the language's code (Chinese as /cn, not /zh_cn).
 */
const AddressCodes = ({ languages }: { languages: string[] }) => {
  const t = useT();

  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">
        {t(
          'In post addresses: what {language} in the post address prefix becomes. Empty uses the code shown.',
        )}
      </p>
      <FormGrid columns={3}>
        {languages.map((code) => (
          <TextInputField
            key={code}
            name={`languagePaths.${code}`}
            label={languageName(code)}
            placeholder={code}
          />
        ))}
      </FormGrid>
    </div>
  );
};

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
      {withDefault(language, languages).includes('mn') && (
        <SwitchField
          name="spellCheck"
          label="Mongolian spell check"
          hint="Underlines misspelled words in posts and pages. Off, only the browser checks them."
        />
      )}
      <AddressCodes languages={withDefault(language, languages)} />
    </FormCard>
  );
};
