import { Label } from 'erxes-ui';
import { FormRow, FormSection } from '~/components/FormRow.tsx';
import type { CustomValues } from '~/lib/customFields.ts';
import type { FieldGroup } from '~/lib/fieldGroups.ts';
import { useT } from '~/i18n/i18n.ts';
import { FieldsWebsite } from '~/lib/website.ts';
import { CustomFieldControl, fieldIcon } from './CustomFieldControl.tsx';

interface Props {
  groups: FieldGroup[];
  values: CustomValues;
  /** What Save found wrong, by field id (English source text). */
  errors: Record<string, string>;
  set: (fieldId: string, value: unknown) => void;
  /** Keeps control ids apart when one form has several sets, one per language. */
  idPrefix?: string;
}

/**
 * A record's custom fields in core's side panel: a heading per field group, then a row per
 * field, saved with the panel's Save. A group's name and its fields' labels are the website's
 * own text, shown as written.
 */
export const CustomFieldRows = ({ groups, values, errors, set, idPrefix = 'custom' }: Props) =>
  groups.map((group) => (
    <FieldsWebsite key={group.id} value={group.websiteId}>
      <FormSection title={group.label}>
        {group.fields.map((field) => {
          const id = `${idPrefix}-${field.id}`;

          return (
            <FormRow
              key={field.id}
              id={id}
              label={field.label}
              icon={fieldIcon(field.type)}
              required={field.isRequired}
              hint={field.description || undefined}
              error={errors[field.id]}
            >
              <CustomFieldControl
                id={id}
                field={field}
                value={values[field.id]}
                onChange={(value) => set(field.id, value)}
                aria-invalid={Boolean(errors[field.id])}
              />
            </FormRow>
          );
        })}
      </FormSection>
    </FieldsWebsite>
  ));

/** The same fields on a page: a group's name, then each label above its control. */
export const CustomFieldStack = ({ groups, values, errors, set, idPrefix = 'custom' }: Props) => {
  const t = useT();

  return groups.map((group) => (
    <FieldsWebsite key={group.id} value={group.websiteId}>
      <div className="space-y-3">
        <h4 className="text-sm font-medium text-muted-foreground">{group.label}</h4>
        {group.fields.map((field) => {
          const id = `${idPrefix}-${field.id}`;
          const error = errors[field.id];

          return (
            <div key={field.id} className="space-y-2">
              <Label htmlFor={id}>{field.label}</Label>
              <CustomFieldControl
                id={id}
                field={field}
                value={values[field.id]}
                onChange={(value) => set(field.id, value)}
                aria-invalid={Boolean(error)}
              />
              {error && <p className="text-xs text-destructive-text">{t(error)}</p>}
            </div>
          );
        })}
      </div>
    </FieldsWebsite>
  ));
};
