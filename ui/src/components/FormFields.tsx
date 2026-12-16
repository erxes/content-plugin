import {
  cn,
  DatePicker,
  Editor,
  Form,
  Input,
  Select,
  Switch,
  Textarea,
  TimeField,
  toIsoDay,
} from 'erxes-ui';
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
  /** Marks the field as one the form can't be saved without. */
  required?: boolean;
}

/** A field's label above its control, the hint and then the error under it. */
export const FormField = ({
  name,
  label,
  hint,
  hideLabel = false,
  required = false,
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
          <Form.Label className={cn(hideLabel && 'sr-only')} required={required}>
            {t(label)}
          </Form.Label>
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
  type?: 'text' | 'password' | 'email' | 'url';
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

/**
 * Rich text kept as HTML, in core's block editor: "/" offers headings, lists,
 * tables, images and files, and images upload to core as they are added.
 */
export const RichText = ({
  value,
  onChange,
  label,
  className,
}: {
  value: string;
  onChange: (html: string) => void;
  /** Already translated: what screen readers call the editor. */
  label: string;
  className?: string;
}) => (
  // BlockNote's sheet reverts the size of every unsized icon in the editor, and its rule is
  // unlayered, so it beats erxes-ui's `size-4` on the slash menu's icons (24px, not 16px, in
  // core too). An important utility wins over it from inside the layer. The menu's rows, `h-7`
  // in a capped list, were held at that height only by those icons.
  <div className="[&_.erxes-suggestion-menu_button]:shrink-0 [&_.erxes-suggestion-menu_svg]:size-4!">
    <Editor initialContent={value} onChange={onChange} isHTML label={label} className={className} />
  </div>
);

/**
 * A body in the rich text editor, as tall as its content and at least 24rem. A `tall` one, an
 * editor's body, is at least 40rem on a wide screen, so it isn't a short box beside the long
 * settings column.
 */
export const RichTextField = ({ tall = false, ...props }: FieldProps & { tall?: boolean }) => {
  const t = useT();

  return (
    <FormField
      {...props}
      render={(field) => (
        <RichText
          value={typeof field.value === 'string' ? field.value : ''}
          onChange={field.onChange}
          label={t(props.label)}
          className={cn('h-auto min-h-96', tall && 'lg:min-h-160')}
        />
      )}
    />
  );
};

const dayOf = (value: string) => value.slice(0, 10);

const timeOf = (value: string) => value.slice(11, 16);

/**
 * A day and a time as one `yyyy-MM-ddTHH:mm` value: core's calendar for the day and its time
 * field beside it. A day picked first starts at 09:00; the time waits until there is a day.
 */
export const DateTimeInput = ({
  value,
  onChange,
  placeholder,
  inForm = false,
}: {
  value: string;
  onChange: (value: string) => void;
  /** English source text, shown while there is no date. */
  placeholder?: string;
  /** In a form field, whose label names the day. */
  inForm?: boolean;
}) => {
  const t = useT();

  const day = (
    <DatePicker
      value={dayOf(value) || undefined}
      placeholder={placeholder && t(placeholder)}
      clearable
      onChange={(date) =>
        onChange(date instanceof Date ? `${toIsoDay(date)}T${timeOf(value) || '09:00'}` : '')
      }
    />
  );

  return (
    <div className="flex gap-2">
      <div className="min-w-0 flex-1">{inForm ? <Form.Control>{day}</Form.Control> : day}</div>
      <TimeField
        aria-label={t('Time')}
        className="w-28"
        value={timeOf(value)}
        disabled={!value}
        onChange={(event) => onChange(`${dayOf(value)}T${event.target.value || '00:00'}`)}
      />
    </div>
  );
};

/** `DateTimeInput` as a form field. */
export const DateTimeField = ({
  placeholder,
  ...props
}: FieldProps & {
  /** English source text, shown while there is no date. */ placeholder?: string;
}) => (
  <FormField
    {...props}
    render={(field) => (
      <DateTimeInput
        inForm
        value={typeof field.value === 'string' ? field.value : ''}
        onChange={field.onChange}
        placeholder={placeholder}
      />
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
export const SwitchField = ({ name, label, hint, required = false }: FieldProps) => {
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
              <Form.Label required={required}>{t(label)}</Form.Label>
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
