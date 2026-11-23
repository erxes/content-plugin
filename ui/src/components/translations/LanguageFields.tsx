import { IconAlignLeft, IconLetterCase } from '@tabler/icons-react';
import { Input, Label, Textarea } from 'erxes-ui';
import type { ReactNode } from 'react';
import { CustomFieldRows, CustomFieldStack } from '~/components/custom-fields/CustomFieldRows.tsx';
import { FormGrid } from '~/components/FormPage.tsx';
import { FormRow, FormSection } from '~/components/FormRow.tsx';
import type { FieldGroup } from '~/lib/fieldGroups.ts';
import { languageName } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import type { Text } from './useTranslations.ts';

/** One language's fields, as either layout takes them. */
export interface LanguageProps {
  language: string;
  labels: { title: string; content?: string };
  text: Text;
  onChange: (text: Text) => void;
  /** The record's custom field groups, edited per language. */
  groups: FieldGroup[];
  /** What Save found wrong with this language's custom values, by field id. */
  errors: Record<string, string>;
}

/** One language in core's side panel: its name as a heading, then its rows. */
export const LanguageFields = ({
  language,
  labels,
  text,
  onChange,
  groups,
  errors,
}: LanguageProps) => {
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
export const LanguageBox = ({
  language,
  labels,
  text,
  onChange,
  groups,
  errors,
}: LanguageProps) => {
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
