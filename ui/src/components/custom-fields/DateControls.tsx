import { DatePicker, localTimeZone, toIsoDay, useFormat, zoneOffset } from 'erxes-ui';
import { DateTimeInput } from '~/components/FormFields.tsx';
import { controlValue, type Field, pickedDays } from '~/lib/customFields.ts';
import { fromLocalInput } from '~/lib/localTime.ts';

/** What a form row passes its control, so its label and its error name the control. */
export interface ControlProps {
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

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

/** A day, a day and a time, or a range of days. */
export const Dates = ({
  field,
  value,
  onChange,
  control,
}: {
  field: Field;
  value: unknown;
  onChange: (value: unknown) => void;
  control: ControlProps;
}) => {
  const text = controlValue(field, value);

  if (field.type === 'datetime') {
    return (
      <DateTimeControl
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
