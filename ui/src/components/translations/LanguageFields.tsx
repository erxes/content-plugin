import type { Icon } from '@tabler/icons-react';
import { Input, Label, Textarea } from 'erxes-ui';
import { CustomFieldRows, CustomFieldStack } from '~/components/custom-fields/CustomFieldRows.tsx';
import { FormGrid } from '~/components/FormPage.tsx';
import { FormRow, FormSection } from '~/components/FormRow.tsx';
import type { FieldGroup } from '~/lib/fieldGroups.ts';
import { languageName } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import type { Text, TextKey } from './useTranslations.ts';

/** A text the record has per language. */
export interface TextField {
  key: TextKey;
  /** English source text, as `hint`. */
  label: string;
  icon: Icon;
  hint?: string;
  /** A textarea of this many rows; an input without. */
  rows?: number;
}

/** One language's fields, as either layout takes them. */
export interface LanguageProps {
  language: string;
  fields: TextField[];
  text: Text;
  onChange: (text: Text) => void;
  /** The record's custom field groups, edited per language. */
  groups: FieldGroup[];
  /** What Save found wrong with this language's custom values, by field id. */
  errors: Record<string, string>;
}

const TextControl = ({
  id,
  field: { key, rows },
  text,
  onChange,
}: {
  id: string;
  field: TextField;
  text: Text;
  onChange: (text: Text) => void;
}) => {
  const control = {
    id,
    value: text[key],
    onChange: (event: { target: { value: string } }) =>
      onChange({ ...text, [key]: event.target.value }),
  };

  return rows ? <Textarea rows={rows} {...control} /> : <Input {...control} />;
};

/** One language in core's side panel: its name as a heading, then its rows. */
export const LanguageFields = ({
  language,
  fields,
  text,
  onChange,
  groups,
  errors,
}: LanguageProps) => {
  const t = useT();
  const id = `translation-${language}`;

  return (
    <FormSection title={t(languageName(language))}>
      {fields.map((field) => (
        <FormRow
          key={field.key}
          id={`${id}-${field.key}`}
          label={field.label}
          icon={field.icon}
          hint={field.hint}
        >
          <TextControl id={`${id}-${field.key}`} field={field} text={text} onChange={onChange} />
        </FormRow>
      ))}
      <CustomFieldRows
        groups={groups}
        values={text.custom}
        errors={errors}
        set={(fieldId, value) =>
          onChange({ ...text, custom: { ...text.custom, [fieldId]: value } })
        }
        idPrefix={`${id}-custom`}
      />
    </FormSection>
  );
};

/** One language on a page: its name as a heading, then its fields with labels above them. */
export const LanguageBox = ({
  language,
  fields,
  text,
  onChange,
  groups,
  errors,
}: LanguageProps) => {
  const t = useT();
  const id = `translation-${language}`;

  return (
    <div className="space-y-4 rounded-md border p-4">
      <h3 className="text-sm font-medium">{t(languageName(language))}</h3>
      <FormGrid>
        {fields.map((field) => (
          <div key={field.key} className="space-y-2">
            <Label htmlFor={`${id}-${field.key}`}>{t(field.label)}</Label>
            <TextControl id={`${id}-${field.key}`} field={field} text={text} onChange={onChange} />
            {field.hint && <p className="text-xs text-muted-foreground">{t(field.hint)}</p>}
          </div>
        ))}
      </FormGrid>
      <CustomFieldStack
        groups={groups}
        values={text.custom}
        errors={errors}
        set={(fieldId, value) =>
          onChange({ ...text, custom: { ...text.custom, [fieldId]: value } })
        }
        idPrefix={`${id}-custom`}
      />
    </div>
  );
};
