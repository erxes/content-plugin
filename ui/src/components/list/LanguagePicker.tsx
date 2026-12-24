import { parseAsString, useQueryState } from 'nuqs';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { languageName } from '~/lib/format.ts';
import type { Website } from '~/lib/types.ts';

/**
 * The language a list reads its rows in, from the address (`?language=`), so a reload or a shared
 * link keeps it; undefined: the list's own (the website's default, or the member's one language).
 */
export const useListLanguage = () => {
  const [language, setLanguage] = useQueryState(
    'language',
    parseAsString.withOptions({ history: 'replace' }),
  );

  return { language: language ?? undefined, setLanguage };
};

/**
 * The list's language, always in its bar on a website with more than one, as the old CMS's
 * language buttons were: `shown` is the one the rows came in.
 */
export const LanguagePicker = ({ website, shown }: { website: Website; shown?: string }) => {
  const { language, setLanguage } = useListLanguage();

  return (
    <ChoiceSelect
      label="Language"
      value={language ?? shown ?? website.language}
      choices={website.languages.map((code) => ({ value: code, label: languageName(code) }))}
      onChange={(next) => void setLanguage(next)}
    />
  );
};
