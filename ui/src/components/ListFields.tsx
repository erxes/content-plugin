import { Form, StringArrayInput } from 'erxes-ui';
import { type FieldProps, FormField } from './FormFields.tsx';
import { MultiPick, type PickItem } from './MultiPick.tsx';
import { useT } from '~/i18n/i18n.ts';

/** The form value as a list of strings, whatever else it holds. */
const stringsOf = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

/** Several values from a list; `shown` changes what is shown, such as the default language always picked. */
export const PickField = ({
  items,
  placeholder,
  shown,
  ...props
}: FieldProps & {
  items: PickItem[];
  /** English source text. */
  placeholder: string;
  shown?: (value: string[]) => string[];
}) => (
  <FormField
    {...props}
    render={(field) => {
      const value = stringsOf(field.value);

      return (
        <Form.Control>
          <MultiPick
            items={items}
            value={shown ? shown(value) : value}
            onChange={field.onChange}
            placeholder={placeholder}
          />
        </Form.Control>
      );
    }}
  />
);

/** Short texts typed one by one, such as keywords, each shown as a removable badge. */
export const TextListField = ({
  placeholder,
  ...props
}: FieldProps & {
  /** English source text. */
  placeholder?: string;
}) => {
  const t = useT();

  return (
    <FormField
      {...props}
      render={(field) => (
        <Form.Control>
          <StringArrayInput
            value={stringsOf(field.value)}
            onValueChange={field.onChange}
            placeholder={placeholder && t(placeholder)}
          />
        </Form.Control>
      )}
    />
  );
};
