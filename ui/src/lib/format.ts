export const humanize = (value: string) => {
  const text = value.replaceAll('_', ' ');

  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** A time from the API as members read it: Nov 9, 10:42. */
export const dateTime = (value: Date | string) =>
  new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

/** Language codes as names: `mn` is Mongolian. */
export const LANGUAGE_NAMES: Record<string, string> = { mn: 'Mongolian', en: 'English' };

export const languageName = (code: string) => LANGUAGE_NAMES[code] ?? code.toUpperCase();

/** A form field's text; a file or a missing field reads as empty. */
export const textOf = (value: FormDataEntryValue | null) =>
  typeof value === 'string' ? value : '';

/** Items typed one per line or comma separated, without blanks or repeats. */
export const listOf = (text: string) => [
  ...new Set(
    text
      .split(/[\s,]+/u)
      .map((item) => item.trim())
      .filter(Boolean),
  ),
];
