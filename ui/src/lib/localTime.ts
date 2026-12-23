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
