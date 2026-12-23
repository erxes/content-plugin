import {
  IconAlignLeft,
  IconCalendar,
  IconCalendarTime,
  IconCalendarWeek,
  IconCircleDot,
  IconHash,
  IconLetterCase,
  IconLibraryPhoto,
  IconLink,
  IconListCheck,
  IconMail,
  IconPackage,
  IconPalette,
  IconPaperclip,
  IconPhone,
  IconPhoto,
  IconSelector,
  IconTable,
  IconTextCaption,
  IconToggleLeft,
  type Icon,
} from '@tabler/icons-react';
import { ColorPicker, Input, PhoneInput, RadioGroup, Switch, Textarea } from 'erxes-ui';
import { CheckList } from '~/components/CheckList.tsx';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { RichText } from '~/components/RichTextField.tsx';
import { FilePicker } from '~/components/media/FileFields.tsx';
import { GalleryPicker, ImagePicker } from '~/components/media/ImageFields.tsx';
import { MultiPick } from '~/components/MultiPick.tsx';
import { controlValue, type Field, listOf, tableOf } from '~/lib/customFields.ts';
import { filesOf, oneFile } from '~/lib/files.ts';
import { type ControlProps, Dates } from './DateControls.tsx';
import { ProductPicker } from './ProductPicker.tsx';
import { SpreadsheetEditor } from './SpreadsheetEditor.tsx';

const ICONS: Record<Field['type'], Icon> = {
  text: IconLetterCase,
  textarea: IconAlignLeft,
  richtext: IconTextCaption,
  number: IconHash,
  date: IconCalendar,
  datetime: IconCalendarTime,
  daterange: IconCalendarWeek,
  boolean: IconToggleLeft,
  select: IconSelector,
  radio: IconCircleDot,
  multiselect: IconListCheck,
  checkbox: IconListCheck,
  email: IconMail,
  phone: IconPhone,
  url: IconLink,
  color: IconPalette,
  file: IconPaperclip,
  image: IconPhoto,
  gallery: IconLibraryPhoto,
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

/** A control that holds more than one text: a table, picked products, a file or images. */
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
    case 'gallery':
      return <GalleryPicker label={field.label} value={filesOf(value)} onChange={onChange} />;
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
 * dates, dates with a time, date ranges, phone numbers, choices, a colour, a file, an image or a gallery, rich text, a spreadsheet, products. It holds the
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
    case 'datetime':
    case 'daterange':
      return <Dates field={field} value={value} onChange={onChange} control={control} />;
    case 'phone':
      return <PhoneInput {...control} value={text} onChange={(phone) => onChange(phone)} />;
    case 'boolean':
      return <Switch {...control} checked={held === true} onCheckedChange={onChange} />;
    case 'color':
      return <ColorPicker id={control.id} className="w-14" value={text} onValueChange={onChange} />;
    case 'spreadsheet':
    case 'products':
    case 'file':
    case 'image':
    case 'gallery':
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
