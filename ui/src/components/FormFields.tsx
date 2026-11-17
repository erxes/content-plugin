import { cn, Form, Input, Select, Switch, Textarea } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useFormContext } from 'react-hook-form';
import type { Choice } from './ChoiceSelect.tsx';
import { MultiPick, type PickItem } from './MultiPick.tsx';
import { useT } from '~/i18n/i18n.ts';

interface FieldProps {
  /** The form value's path, such as `storeName` or `connection.url`. */
  name: string;
  /** English source text, as `hint`. */
  label: string;
  hint?: string;
  /** For a card whose title already names its one field, such as a body editor. */
  hideLabel?: boolean;
}

/** A field's label above its control, the hint and then the error under it. */
export const FormField = ({
  name,
  label,
  hint,
  hideLabel = false,
  render,
}: FieldProps & {
  render: (field: { value: unknown; onChange: (value: unknown) => void }) => ReactNode;
}) => {
  const t = useT();
  const { control } = useFormContext();

  return (
    <Form.Field
      control={control}
      name={name}
      render={({ field }) => (
        <Form.Item>
          <Form.Label className={cn(hideLabel && 'sr-only')}>{t(label)}</Form.Label>
          {render(field)}
          {hint && <Form.Description>{t(hint)}</Form.Description>}
          <Form.Message />
        </Form.Item>
      )}
    />
  );
};

/** Text, or a number typed as text: `suffix` names its unit (₮, %, days). */
export const TextInputField = ({
  suffix,
  type = 'text',
  inputMode,
  autoComplete,
  placeholder,
  ...props
}: FieldProps & {
  suffix?: string;
  type?: 'text' | 'password' | 'email' | 'url' | 'datetime-local';
  inputMode?: 'decimal' | 'numeric';
  autoComplete?: string;
  placeholder?: string;
}) => {
  const t = useT();

  return (
    <FormField
      {...props}
      render={(field) => (
        <div className="flex items-center gap-2">
          <Form.Control>
            <Input
              value={typeof field.value === 'string' ? field.value : ''}
              onChange={(event) => field.onChange(event.target.value)}
              type={type}
              inputMode={inputMode}
              autoComplete={autoComplete}
              placeholder={placeholder}
            />
          </Form.Control>
          {suffix && <span className="shrink-0 text-sm text-muted-foreground">{t(suffix)}</span>}
        </div>
      )}
    />
  );
};

export const TextareaField = ({
  rows = 3,
  text,
  ...props
}: FieldProps & { rows?: number; /** `code` for HTML or JSON. */ text?: 'code' }) => (
  <FormField
    {...props}
    render={(field) => (
      <Form.Control>
        <Textarea
          rows={rows}
          text={text}
          value={typeof field.value === 'string' ? field.value : ''}
          onChange={(event) => field.onChange(event.target.value)}
        />
      </Form.Control>
    )}
  />
);

/** One of a fixed set of values. */
export const ChoiceField = ({ choices, ...props }: FieldProps & { choices: Choice<string>[] }) => {
  const t = useT();

  return (
    <FormField
      {...props}
      render={(field) => (
        <Select
          value={typeof field.value === 'string' ? field.value : ''}
          onValueChange={(value: string) => {
            const found = choices.find((choice) => choice.value === value);

            if (found) field.onChange(found.value);
          }}
        >
          <Form.Control>
            <Select.Trigger variant="bordered">
              <Select.Value />
            </Select.Trigger>
          </Form.Control>
          <Select.Content>
            {choices.map((choice) => (
              <Select.Item key={choice.value} value={choice.value}>
                {t(choice.label)}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
      )}
    />
  );
};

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
      const value = Array.isArray(field.value)
        ? field.value.filter((item): item is string => typeof item === 'string')
        : [];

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

/** An on/off setting: the switch, its label and the hint beside it. */
export const SwitchField = ({ name, label, hint }: FieldProps) => {
  const t = useT();
  const { control } = useFormContext();

  return (
    <Form.Field
      control={control}
      name={name}
      render={({ field }) => (
        <Form.Item>
          <div className="flex items-start gap-3">
            <Form.Control>
              <Switch
                className="mt-0.5"
                checked={field.value === true}
                onCheckedChange={(checked) => field.onChange(checked)}
              />
            </Form.Control>
            <div className="space-y-1">
              <Form.Label>{t(label)}</Form.Label>
              {hint && <Form.Description>{t(hint)}</Form.Description>}
              <Form.Message />
            </div>
          </div>
        </Form.Item>
      )}
    />
  );
};

/** A value shown, not edited, laid out as a field: its label above it. */
export const FormValue = ({ label, children }: { label: string; children: ReactNode }) => {
  const t = useT();

  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{t(label)}</p>
      <div className="text-sm">{children}</div>
    </div>
  );
};
