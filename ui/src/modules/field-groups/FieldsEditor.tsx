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
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { FormRow, FormRowGroup, FormSection } from '~/components/FormRow.tsx';
import { type FieldDraft, FIELD_TYPES, hasOptions } from '~/lib/fieldGroups.ts';
import { humanize } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import { move } from '~/lib/tree.ts';

const TYPE_CHOICES = FIELD_TYPES.map((value) => ({ value, label: humanize(value) }));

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

/** One field of the group: its label as the sub-heading, then a row per setting. */
const FieldEntry = ({
  index,
  field,
  onChange,
  buttons,
}: {
  index: number;
  field: FieldDraft;
  onChange: (field: FieldDraft) => void;
  buttons: React.ReactNode;
}) => {
  const t = useT();
  const id = `group-field-${index}`;

  return (
    <FormRowGroup title={field.label || t('New field')} actions={buttons}>
      <FormRow id={`${id}-label`} label="Label" icon={IconLetterCase} required>
        <Input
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
          choices={TYPE_CHOICES}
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
      {hasOptions(field.type) && (
        <FormRow id={`${id}-options`} label="Options" icon={IconList} hint="One option per line">
          <Textarea
            id={`${id}-options`}
            rows={3}
            value={field.options}
            onChange={(event) => onChange({ ...field, options: event.target.value })}
          />
        </FormRow>
      )}
    </FormRowGroup>
  );
};

/** A group's fields in order, under their own heading; codes left empty follow the labels. */
export const FieldsEditor = ({
  fields,
  onChange,
}: {
  fields: FieldDraft[];
  onChange: (fields: FieldDraft[]) => void;
}) => {
  const t = useT();
  // A new field has no id yet; it keeps its key when an earlier one goes.
  const keys = useItemKeys(fields.length);

  return (
    <FormSection
      title={t('Fields')}
      actions={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            keys.added();
            onChange([
              ...fields,
              { label: '', code: '', type: 'text', isRequired: false, options: '' },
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
          index={index}
          field={field}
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
