import {
  IconAlignLeft,
  IconCalendar,
  IconCalendarTime,
  IconCircleDot,
  IconHash,
  IconLetterCase,
  IconLink,
  IconListCheck,
  IconMail,
  IconPackage,
  IconPalette,
  IconPaperclip,
  IconPhoto,
  IconSelector,
  IconTable,
  IconTextCaption,
  IconToggleLeft,
  type Icon,
} from '@tabler/icons-react';
import {
  ColorPicker,
  DatePicker,
  Input,
  localTimeZone,
  RadioGroup,
  Switch,
  Textarea,
  toIsoDay,
  useFormat,
  zoneOffset,
} from 'erxes-ui';
import { CheckList } from '~/components/CheckList.tsx';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { DateTimeInput } from '~/components/FormFields.tsx';
import { RichText } from '~/components/RichTextField.tsx';
import { FilePicker } from '~/components/media/FileFields.tsx';
import { ImagePicker } from '~/components/media/ImageFields.tsx';
import { MultiPick } from '~/components/MultiPick.tsx';
import { controlValue, type Field, listOf, tableOf } from '~/lib/customFields.ts';
import { oneFile } from '~/lib/files.ts';
import { fromLocalInput } from '~/lib/localTime.ts';
import { ProductPicker } from './ProductPicker.tsx';
import { SpreadsheetEditor } from './SpreadsheetEditor.tsx';

const ICONS: Record<Field['type'], Icon> = {
  text: IconLetterCase,
  textarea: IconAlignLeft,
  richtext: IconTextCaption,
  number: IconHash,
  date: IconCalendar,
  datetime: IconCalendarTime,
  boolean: IconToggleLeft,
  select: IconSelector,
  radio: IconCircleDot,
  multiselect: IconListCheck,
  checkbox: IconListCheck,
  email: IconMail,
  url: IconLink,
  color: IconPalette,
  file: IconPaperclip,
  image: IconPhoto,
  spreadsheet: IconTable,
  products: IconPackage,
};

/** The icon a field's row shows, by its type. */
export const fieldIcon = (type: Field['type']) => ICONS[type];

const INPUT_TYPES: Partial<Record<Field['type'], string>> = {
  email: 'email',
  url: 'url',
};

/** "No value" in a select, which can't hold an empty one. */
const NONE = '__none__';

/** What a form row passes its control, so its label and its error name the control. */
export interface ControlProps {
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

/** Several options from a list, or one of them as radio buttons. */
const Choices = ({
  field,
  text,
  list,
  onChange,
  control,
}: {
  field: Field;
  text: string;
  list: string[];
  onChange: (value: unknown) => void;
  control: ControlProps;
}) => {
  if (field.type === 'radio') {
    return (
      <RadioGroup
        {...control}
        aria-label={field.label}
        value={text}
        onValueChange={(picked) => onChange(picked)}
      >
        {field.options.map((option) => (
          <label key={option} className="flex items-center gap-2">
            <RadioGroup.Item value={option} />
            {option}
          </label>
        ))}
      </RadioGroup>
    );
  }

  if (field.type === 'checkbox') {
    return (
      <CheckList
        id={control.id}
        label={field.label}
        items={field.options.map((option) => ({ value: option, label: option }))}
        value={list}
        onChange={onChange}
      />
    );
  }

  if (field.type === 'multiselect') {
    return (
      <MultiPick
        id={control.id}
        items={field.options.map((option) => ({ value: option, label: option }))}
        value={list}
        onChange={onChange}
        placeholder="Pick options"
      />
    );
  }

  return (
    <ChoiceSelect
      label={field.label}
      value={text || NONE}
      choices={[
        { value: NONE, label: 'None' },
        ...field.options.map((option) => ({ value: option, label: option })),
      ]}
      onChange={(picked) => onChange(picked === NONE ? '' : picked)}
    />
  );
};

/**
 * A day and a time in the member's time zone, and under them the moment as the member's language
 * writes it, with the zone's offset, so it is plain which clock the time is on.
 */
const DateTimeControl = ({
  text,
  onChange,
  control,
}: {
  text: string;
  onChange: (value: unknown) => void;
  control: ControlProps;
}) => {
  const format = useFormat();
  const moment = fromLocalInput(text);
  const zone = localTimeZone();

  return (
    <div className="space-y-1">
      <DateTimeInput {...control} value={text} onChange={onChange} />
      {moment && (
        <p className="text-xs text-muted-foreground">
          {format.dateTime(moment)}
          {zone && `, ${zoneOffset(zone)}`}
        </p>
      )}
    </div>
  );
};

/** A control that holds more than one text: a table, picked products, a file or an image. */
const Collection = ({
  field,
  value,
  onChange,
  id,
}: {
  field: Field;
  value: unknown;
  onChange: (value: unknown) => void;
  id?: string;
}) => {
  switch (field.type) {
    case 'spreadsheet':
      return <SpreadsheetEditor label={field.label} value={tableOf(value)} onChange={onChange} />;
    case 'products':
      return (
        <ProductPicker id={id} label={field.label} value={listOf(value)} onChange={onChange} />
      );
    case 'file':
      return (
        <FilePicker
          label={field.label}
          icon={IconPaperclip}
          value={oneFile(value)}
          onChange={onChange}
        />
      );
    default:
      return <ImagePicker label={field.label} value={oneFile(value)} onChange={onChange} />;
  }
};

const CHOICE_TYPES = new Set<Field['type']>(['select', 'radio', 'multiselect', 'checkbox']);

/**
 * A custom field's control, by its type, from erxes-ui's and this plugin's parts: text, numbers,
 * dates, dates with a time, choices, a colour, a file or an image, rich text, a spreadsheet, products. It holds the
 * value as `controlValue` reads it; `customFieldsDataOf` turns that into what the API stores.
 */
export const CustomFieldControl = ({
  field,
  value,
  onChange,
  ...control
}: ControlProps & {
  field: Field;
  value: unknown;
  onChange: (value: unknown) => void;
}) => {
  const held = controlValue(field, value);
  const text = typeof held === 'string' ? held : '';

  if (CHOICE_TYPES.has(field.type)) {
    return (
      <Choices
        field={field}
        text={text}
        list={listOf(value)}
        onChange={onChange}
        control={control}
      />
    );
  }

  switch (field.type) {
    case 'textarea':
      return (
        <Textarea
          {...control}
          rows={3}
          value={text}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    case 'richtext':
      return <RichText value={text} onChange={onChange} label={field.label} />;
    case 'date':
      return (
        <DatePicker
          {...control}
          value={text || undefined}
          clearable
          onChange={(date) => onChange(date instanceof Date ? toIsoDay(date) : '')}
        />
      );
    case 'datetime':
      return <DateTimeControl text={text} onChange={onChange} control={control} />;
    case 'boolean':
      return <Switch {...control} checked={held === true} onCheckedChange={onChange} />;
    case 'color':
      return <ColorPicker id={control.id} className="w-14" value={text} onValueChange={onChange} />;
    case 'spreadsheet':
    case 'products':
    case 'file':
    case 'image':
      return <Collection field={field} value={value} onChange={onChange} id={control.id} />;
    default:
      return (
        <Input
          {...control}
          type={INPUT_TYPES[field.type] ?? 'text'}
          inputMode={field.type === 'number' ? 'decimal' : undefined}
          value={text}
          onChange={(event) => onChange(event.target.value)}
        />
      );
  }
};
