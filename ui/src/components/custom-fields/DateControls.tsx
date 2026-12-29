import { DatePicker, toIsoDay, useFormat } from 'erxes-ui';
import { DateTimeInput } from '~/components/FormFields.tsx';
import { type AnyField, controlValue, pickedDays } from '~/lib/customFields.ts';
import { useT } from '~/i18n/i18n.ts';
import { fromLocalInput, offsetAt } from '~/lib/localTime.ts';

/** What a form row passes its control, so its label and its error name the control. */
export interface ControlProps {
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

/**
 * A day and a time in the member's time zone, and under them the moment as the member's language
 * writes it, with the zone's offset on that day, so it is plain which clock the time is on.
 */
const DateTimeControl = ({
  label,
  text,
  onChange,
  control,
}: {
  /** The field's label, which names its time box. */
  label: string;
  text: string;
  onChange: (value: unknown) => void;
  control: ControlProps;
}) => {
  const t = useT();
  const format = useFormat();
  const moment = fromLocalInput(text);

  return (
    <div className="space-y-1">
      <DateTimeInput
        {...control}
        value={text}
        onChange={onChange}
        timeLabel={t('{{name}} time', { name: label })}
      />
      {moment && (
        <p className="text-xs text-muted-foreground">
          {format.dateTime(moment)}, {offsetAt(format.date, moment)}
        </p>
      )}
    </div>
  );
};

/** A day, a day and a time, or a range of days. */
export const Dates = ({
  field,
  value,
  onChange,
  control,
}: {
  field: AnyField;
  value: unknown;
  onChange: (value: unknown) => void;
  control: ControlProps;
}) => {
  const text = controlValue(field, value);

  if (field.type === 'datetime') {
    return (
      <DateTimeControl
        label={field.label}
        text={typeof text === 'string' ? text : ''}
        onChange={onChange}
        control={control}
      />
    );
  }

  if (field.type === 'daterange') {
    return (
      <DatePicker
        {...control}
        mode="range"
        value={pickedDays(value) ?? undefined}
        clearable
        onChange={(picked) =>
          onChange(
            picked && !(picked instanceof Date) && !Array.isArray(picked) && picked.from
              ? { from: toIsoDay(picked.from), ...(picked.to && { to: toIsoDay(picked.to) }) }
              : null,
          )
        }
      />
    );
  }

  return (
    <DatePicker
      {...control}
      value={typeof text === 'string' && text ? text : undefined}
      clearable
      onChange={(date) => onChange(date instanceof Date ? toIsoDay(date) : '')}
    />
  );
};
