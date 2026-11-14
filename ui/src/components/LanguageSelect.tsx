import { languageName } from '../lib/format.ts';
import { ChoiceSelect } from './ChoiceSelect.tsx';

/** Which of the website's languages to show; hidden when it has one. */
export const LanguageSelect = ({
  languages,
  value,
  onChange,
}: {
  languages: string[];
  value: string;
  onChange: (language: string) => void;
}) =>
  languages.length > 1 ? (
    <div className="w-40">
      <ChoiceSelect
        label="Language"
        value={value}
        choices={languages.map((code) => ({ value: code, label: languageName(code) }))}
        onChange={onChange}
      />
    </div>
  ) : null;
