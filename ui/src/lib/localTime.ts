const pad = (value: number) => String(value).padStart(2, '0');

/**
 * A moment as a local `yyyy-MM-ddTHH:mm` value, as `DateTimeInput` holds it, in the member's
 * time zone; empty when there is none or it is not a date.
 */
export const toLocalInput = (value: Date | string | null) => {
  if (!value) return '';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '';

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/** A `DateTimeInput` value as a date, or null when it is empty. */
export const fromLocalInput = (value: string) => (value ? new Date(value) : null);

/**
 * The offset the browser's clock had at a moment, like "UTC-4" for a July day in New York, so a
 * summer date picked in winter reads summer time. `date` is erxes-ui's formatter.
 */
export const offsetAt = (date: (value: Date, pattern: string) => string, moment: Date) =>
  date(moment, 'O').replace('GMT', 'UTC');
