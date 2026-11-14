import { IconArrowDown, IconArrowUp, IconPlus, IconTrash } from '@tabler/icons-react';
import { Button, Input, Switch, Textarea } from 'erxes-ui';
import { ChoiceSelect } from '../../components/ChoiceSelect.tsx';
import { type FieldDraft, FIELD_TYPES, hasOptions } from '../../lib/fieldGroups.ts';
import { humanize } from '../../lib/format.ts';
import { useT } from '../../lib/i18n.ts';
import { move } from '../../lib/tree.ts';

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

const FieldRow = ({
  field,
  onChange,
  onMove,
  onRemove,
  first,
  last,
}: {
  field: FieldDraft;
  onChange: (field: FieldDraft) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
  first: boolean;
  last: boolean;
}) => {
  const t = useT();

  return (
    <div className="flex flex-col gap-2 rounded-md border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label={t('Field label')}
          placeholder={t('Label')}
          className="w-44"
          value={field.label}
          onChange={(event) => onChange({ ...field, label: event.target.value })}
        />
        <Input
          aria-label={t('Field code')}
          placeholder={t('Code')}
          className="w-36 font-mono"
          value={field.code}
          onChange={(event) => onChange({ ...field, code: event.target.value })}
        />
        <div className="w-36">
          <ChoiceSelect
            label="Field type"
            value={field.type}
            choices={TYPE_CHOICES}
            onChange={(type) => onChange({ ...field, type })}
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Switch
            checked={field.isRequired}
            onCheckedChange={(isRequired) => onChange({ ...field, isRequired })}
          />
          {t('Required')}
        </label>
        <span className="flex-1" />
        <RowButtons first={first} last={last} onMove={onMove} onRemove={onRemove} />
      </div>
      {hasOptions(field.type) && (
        <Textarea
          aria-label={t('Options')}
          placeholder={t('One option per line')}
          rows={3}
          value={field.options}
          onChange={(event) => onChange({ ...field, options: event.target.value })}
        />
      )}
    </div>
  );
};

/** A group's fields in order; codes left empty follow the labels. */
export const FieldsEditor = ({
  fields,
  onChange,
}: {
  fields: FieldDraft[];
  onChange: (fields: FieldDraft[]) => void;
}) => {
  const t = useT();

  return (
    <div className="flex flex-col gap-2">
      {fields.map((field, index) => (
        <FieldRow
          key={field.id ?? `new-${index}`}
          field={field}
          first={index === 0}
          last={index === fields.length - 1}
          onChange={(next) => onChange(fields.map((row, at) => (at === index ? next : row)))}
          onMove={(delta) => onChange(move(fields, index, delta))}
          onRemove={() => onChange(fields.filter((_, at) => at !== index))}
        />
      ))}
      <Button
        type="button"
        variant="outline"
        className="self-start"
        onClick={() =>
          onChange([
            ...fields,
            { label: '', code: '', type: 'text', isRequired: false, options: '' },
          ])
        }
      >
        <IconPlus />
        {t('Add field')}
      </Button>
    </div>
  );
};
