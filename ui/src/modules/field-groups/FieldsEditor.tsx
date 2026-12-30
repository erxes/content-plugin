import {
  IconArrowDown,
  IconArrowUp,
  IconAsterisk,
  IconCode,
  IconLetterCase,
  IconList,
  IconPlus,
  IconTrash,
  IconTypography,
} from '@tabler/icons-react';
import { Button, Input, Switch, Textarea, useItemKeys } from 'erxes-ui';
import { useEffect, useRef, useState } from 'react';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { FormRow, FormRowGroup, FormSection } from '~/components/FormRow.tsx';
import { type FieldDraft, FIELD_TYPES, hasOptions, isRowType } from '~/lib/fieldGroups.ts';
import { humanize } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import { move } from '~/lib/tree.ts';

/** Type names that read better than their code. */
const TYPE_LABELS: Partial<Record<FieldDraft['type'], string>> = {
  datetime: 'Date and time',
  daterange: 'Date range',
  posts: 'Linked posts',
  pages: 'Linked pages',
  repeater: 'Repeating rows',
};

const TYPE_CHOICES = FIELD_TYPES.map((value) => ({
  value,
  label: TYPE_LABELS[value] ?? humanize(value),
}));

/** A repeater's rows hold any field but another repeater. */
const ROW_TYPE_CHOICES = TYPE_CHOICES.filter((choice) => isRowType(choice.value));

const RowButtons = ({
  first,
  last,
  onMove,
  onRemove,
}: {
  first: boolean;
  last: boolean;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}) => {
  const t = useT();

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t('Move up')}
        disabled={first}
        onClick={() => onMove(-1)}
      >
        <IconArrowUp />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t('Move down')}
        disabled={last}
        onClick={() => onMove(1)}
      >
        <IconArrowDown />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t('Remove field')}
        onClick={onRemove}
      >
        <IconTrash />
      </Button>
    </>
  );
};

/** The choices of a select, radio or checkbox field. */
const OptionsRow = ({
  id,
  field,
  onChange,
}: {
  id: string;
  field: FieldDraft;
  onChange: (field: FieldDraft) => void;
}) => (
  <FormRow id={`${id}-options`} label="Options" icon={IconList} hint="One option per line">
    <Textarea
      id={`${id}-options`}
      // Every option in view, with a line to type the next, up to 12 before it scrolls.
      rows={Math.min(12, Math.max(3, field.options.split('\n').length + 1))}
      value={field.options}
      onChange={(event) => onChange({ ...field, options: event.target.value })}
    />
  </FormRow>
);

/** One field of the group: its label as the sub-heading, then a row per setting. */
const FieldEntry = ({
  id,
  field,
  inRow,
  onChange,
  buttons,
  justAdded,
  onShown,
}: {
  /** Starts its controls' ids. */
  id: string;
  field: FieldDraft;
  /** One of a repeater's own fields. */
  inRow: boolean;
  onChange: (field: FieldDraft) => void;
  buttons: React.ReactNode;
  /** Added by Add field just now: it comes into view with its label ready to type. */
  justAdded: boolean;
  onShown: () => void;
}) => {
  const t = useT();
  const label = useRef<HTMLInputElement>(null);

  // A field added at the end may be below the panel's fold: bring it to the middle, so its
  // settings show under the label, and focus the label without a second jump.
  useEffect(() => {
    if (!justAdded || !label.current) return;

    label.current.focus({ preventScroll: true });
    label.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    onShown();
  }, [justAdded, onShown]);

  return (
    <FormRowGroup title={field.label || t('New field')} actions={buttons}>
      <FormRow id={`${id}-label`} label="Label" icon={IconLetterCase} required>
        <Input
          ref={label}
          id={`${id}-label`}
          value={field.label}
          onChange={(event) => onChange({ ...field, label: event.target.value })}
        />
      </FormRow>
      <FormRow
        id={`${id}-code`}
        label="Code"
        icon={IconCode}
        hint="Left empty, it follows the label."
      >
        <Input
          id={`${id}-code`}
          text="code"
          value={field.code}
          onChange={(event) => onChange({ ...field, code: event.target.value })}
        />
      </FormRow>
      <FormRow label="Field type" icon={IconTypography}>
        <ChoiceSelect
          label="Field type"
          value={field.type}
          choices={inRow ? ROW_TYPE_CHOICES : TYPE_CHOICES}
          onChange={(type) => onChange({ ...field, type })}
        />
      </FormRow>
      <FormRow id={`${id}-required`} label="Required" icon={IconAsterisk}>
        <Switch
          id={`${id}-required`}
          checked={field.isRequired}
          onCheckedChange={(isRequired) => onChange({ ...field, isRequired })}
        />
      </FormRow>
      {hasOptions(field.type) && <OptionsRow id={id} field={field} onChange={onChange} />}
      {field.type === 'repeater' && (
        <div className="ml-3 border-l pl-3">
          <FieldsEditor
            idPrefix={`${id}-row`}
            fields={field.fields}
            onChange={(fields) => onChange({ ...field, fields })}
          />
        </div>
      )}
    </FormRowGroup>
  );
};

/**
 * A group's fields in order, under their own heading, or with `idPrefix` the fields each row of a
 * repeater has; codes left empty follow the labels.
 */
export const FieldsEditor = ({
  fields,
  idPrefix,
  onChange,
}: {
  idPrefix?: string;
  fields: FieldDraft[];
  onChange: (fields: FieldDraft[]) => void;
}) => {
  const t = useT();
  // A new field has no id yet; it keeps its key when an earlier one goes.
  const keys = useItemKeys(fields.length);
  const [added, setAdded] = useState<number | null>(null);

  return (
    <FormSection
      title={t(idPrefix ? 'Fields of each row' : 'Fields')}
      actions={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            keys.added();
            setAdded(fields.length);
            onChange([
              ...fields,
              { label: '', code: '', type: 'text', isRequired: false, options: '', fields: [] },
            ]);
          }}
        >
          <IconPlus />
          {t('Add field')}
        </Button>
      }
    >
      {!fields.length && <p className="text-xs text-muted-foreground">{t('No fields yet')}</p>}
      {fields.map((field, index) => (
        <FieldEntry
          key={field.id ?? keys.keyAt(index)}
          id={`${idPrefix ?? 'group-field'}-${index}`}
          field={field}
          inRow={idPrefix !== undefined}
          justAdded={index === added}
          onShown={() => setAdded(null)}
          onChange={(next) => onChange(fields.map((row, at) => (at === index ? next : row)))}
          buttons={
            <RowButtons
              first={index === 0}
              last={index === fields.length - 1}
              onMove={(delta) => onChange(move(fields, index, delta))}
              onRemove={() => {
                keys.removed(index);
                onChange(fields.filter((_, at) => at !== index));
              }}
            />
          }
        />
      ))}
    </FormSection>
  );
};
