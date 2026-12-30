import { cn, Form } from 'erxes-ui';
import { FormField, SwitchField } from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import type { Field } from '~/lib/customFields.ts';
import type { FieldGroup } from '~/lib/fieldGroups.ts';
import { FieldsWebsite } from '~/lib/website.ts';
import { CustomFieldControl } from './CustomFieldControl.tsx';

/**
 * A card per field group on a record's own page. The values are the form's
 * `custom.<field id>`; a group's name and its fields' labels are the website's own text, shown
 * as written.
 */
/** Types that need the card's width; the others sit two to a row, as a page's short fields do. */
const WIDE = new Set<Field['type']>([
  'boolean',
  'datetime',
  'daterange',
  'textarea',
  'richtext',
  'radio',
  'checkbox',
  'multiselect',
  'file',
  'image',
  'gallery',
  'spreadsheet',
  'products',
  'posts',
  'pages',
  'repeater',
]);

/** One field: a yes/no as a switch beside its label, any other with its label above it. */
const CustomField = ({ field }: { field: Field }) =>
  field.type === 'boolean' ? (
    <SwitchField
      name={`custom.${field.id}`}
      label={field.label}
      hint={field.description || undefined}
      required={field.isRequired}
    />
  ) : (
    <FormField
      name={`custom.${field.id}`}
      label={field.label}
      hint={field.description || undefined}
      required={field.isRequired}
      render={(control) => (
        <Form.Control>
          <CustomFieldControl field={field} value={control.value} onChange={control.onChange} />
        </Form.Control>
      )}
    />
  );

export const CustomFieldCards = ({
  groups,
  description,
}: {
  groups: FieldGroup[];
  /** English source text under each card's title. */
  description?: string;
}) =>
  groups.map((group) => (
    <FieldsWebsite key={group.id} value={group.websiteId}>
      <FormCard title={group.label} description={description}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {group.fields.map((field) => (
            // Text the controls inherit, such as an option's label, reads at the inputs' size.
            <div
              key={field.id}
              className={cn('min-w-0 text-sm', WIDE.has(field.type) && 'sm:col-span-2')}
            >
              <CustomField field={field} />
            </div>
          ))}
        </div>
      </FormCard>
    </FieldsWebsite>
  ));
