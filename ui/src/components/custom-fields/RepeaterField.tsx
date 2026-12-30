import { IconArrowDown, IconArrowUp, IconPlus, IconTrash } from '@tabler/icons-react';
import { Button, Label, useItemKeys } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useT } from '~/i18n/i18n.ts';
import {
  customProblems,
  type CustomValues,
  type Field,
  rowsOf,
  type RowField,
} from '~/lib/customFields.ts';
import { move } from '~/lib/tree.ts';
import type { ControlProps } from './DateControls.tsx';

/** Moves a row up or down, or takes it out. */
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
  const button = { type: 'button', variant: 'ghost', size: 'icon' } as const;

  return (
    <div className="flex shrink-0 items-center">
      <Button {...button} aria-label={t('Move up')} disabled={first} onClick={() => onMove(-1)}>
        <IconArrowUp />
      </Button>
      <Button {...button} aria-label={t('Move down')} disabled={last} onClick={() => onMove(1)}>
        <IconArrowDown />
      </Button>
      <Button {...button} aria-label={t('Remove row')} onClick={onRemove}>
        <IconTrash />
      </Button>
    </div>
  );
};

/** Draws one field of a row. */
type RenderControl = (control: {
  field: RowField;
  id: string;
  value: unknown;
  onChange: (value: unknown) => void;
  'aria-invalid': boolean;
}) => ReactNode;

/** One row's fields, each under its label, with what is wrong once Save refused it. */
const RowFields = ({
  id,
  fields,
  row,
  checked,
  onChange,
  renderControl,
}: {
  /** Starts its controls' ids. */
  id: string;
  fields: RowField[];
  row: CustomValues;
  checked: boolean;
  onChange: (row: CustomValues) => void;
  renderControl: RenderControl;
}) => {
  const t = useT();
  const problems = checked ? customProblems(fields, row) : {};

  return fields.map((field) => {
    const controlId = `${id}-${field.id}`;
    const problem = problems[field.id];

    return (
      <div key={field.id} className="flex flex-col gap-1.5">
        <Label htmlFor={controlId}>{field.label}</Label>
        {renderControl({
          field,
          id: controlId,
          value: row[field.id],
          onChange: (value) => onChange({ ...row, [field.id]: value }),
          'aria-invalid': Boolean(problem),
        })}
        {problem && <p className="text-xs text-destructive-text">{t(problem)}</p>}
      </div>
    );
  });
};

/** A repeater: rows of the same fields, as many as the member adds, in their order. */
export const RepeaterField = ({
  field,
  value,
  onChange,
  renderControl,
  id = field.id,
  'aria-invalid': invalid,
}: Pick<ControlProps, 'id' | 'aria-invalid'> & {
  field: Field;
  value: unknown;
  onChange: (value: unknown) => void;
  renderControl: RenderControl;
}) => {
  const t = useT();
  const rows = rowsOf(value);
  const keys = useItemKeys(rows.length);

  return (
    <fieldset aria-label={field.label} className="flex w-full min-w-0 flex-col gap-3">
      {rows.map((row, index) => (
        <div
          key={keys.keyAt(index)}
          className="flex min-w-0 flex-col gap-4 rounded-md border px-3 pt-2 pb-4"
        >
          <div className="flex min-h-9 items-center justify-between gap-3">
            <span className="text-sm font-medium">
              {t('Row {{number}}', { number: index + 1 })}
            </span>
            <RowButtons
              first={index === 0}
              last={index === rows.length - 1}
              onMove={(delta) => onChange(move(rows, index, delta))}
              onRemove={() => {
                keys.removed(index);
                onChange(rows.filter((_, at) => at !== index));
              }}
            />
          </div>
          <RowFields
            id={`${id}-${index}`}
            fields={field.fields}
            row={row}
            checked={Boolean(invalid)}
            onChange={(next) => onChange(rows.map((each, at) => (at === index ? next : each)))}
            renderControl={renderControl}
          />
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        onClick={() => {
          keys.added();
          onChange([...rows, {}]);
        }}
      >
        <IconPlus />
        {t('Add row')}
      </Button>
    </fieldset>
  );
};
