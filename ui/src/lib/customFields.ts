import { filesOf, oneFile } from './files.ts';
import type { FieldGroup } from './fieldGroups.ts';
import { z } from 'zod';
import { fromLocalInput, toLocalInput } from './localTime.ts';
import type { Outputs } from './types.ts';

export type Field = FieldGroup['fields'][number];

/** A value as the API stores it: `{ field: <field id>, value }`. */
export type CustomFieldValue = Outputs['posts']['get']['post']['customFieldsData'][number];

/** A form's values by field id, as the controls hold them. */
export type CustomValues = Record<string, unknown>;

/** What a field group can show on, as the website API decides it. */
export type Owner =
  | { kind: 'post'; id?: string; type: string; categoryIds: string[] }
  | { kind: 'page'; id?: string }
  | { kind: 'category'; id?: string };

const showsOn = (group: FieldGroup, owner: Owner) => {
  switch (owner.kind) {
    case 'post':
      return (
        group.postTypeIds.includes(owner.type) ||
        (owner.id !== undefined && group.postIds.includes(owner.id)) ||
        group.categoryIds.some((id) => owner.categoryIds.includes(id))
      );
    case 'page':
      return (
        group.postTypeIds.includes('page') ||
        (owner.id !== undefined && group.pageIds.includes(owner.id))
      );
    case 'category':
      return (
        group.postTypeIds.includes('category') ||
        (owner.id !== undefined && group.categoryIds.includes(owner.id))
      );
  }
};

/** The groups, in their order, that show on the record, each with at least one field. */
export const groupsFor = (groups: FieldGroup[], owner: Owner) =>
  groups.filter((group) => group.fields.length > 0 && showsOn(group, owner));

/** The fields of those groups. */
export const groupFields = (groups: FieldGroup[]) => groups.flatMap((group) => group.fields);

/** Saved values as a form starts with them. */
export const valuesOf = (data: CustomFieldValue[]): CustomValues =>
  Object.fromEntries(data.map((entry) => [entry.field, entry.value]));

/**
 * The values another language starts with: its own once it has any, else a copy of the default
 * language's. The website shows a language's own set in place of the default's, so a language
 * keeps every value it saved, even one the default language changes later.
 */
export const languageValues = (own: CustomFieldValue[], base: CustomFieldValue[]) =>
  valuesOf(own.length ? own : base);

const textOf = (value: unknown) =>
  typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';

/** A form value as a list of texts, such as picked options or products. */
export const listOf = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

const cellOf = (cell: unknown) =>
  typeof cell === 'string' ? cell : typeof cell === 'number' ? String(cell) : '';

/** A spreadsheet's rows of cells, the first the header; anything else reads as no rows. */
export const tableOf = (value: unknown): string[][] =>
  Array.isArray(value) ? value.map((row) => (Array.isArray(row) ? row.map(cellOf) : [])) : [];

const blank = (cells: string[]) => cells.every((cell) => !cell.trim());

/** A table without the empty rows and columns at its end; none when nothing is filled in. */
const trimTable = (table: string[][]) => {
  const rows = table.slice(0, table.findLastIndex((row) => !blank(row)) + 1);
  const width = Math.max(0, ...rows.map((row) => row.findLastIndex((cell) => cell.trim()) + 1));

  return rows.map((row) => Array.from({ length: width }, (_, at) => row[at] ?? ''));
};

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);

/** A date range's days, `{ from, to }` as `yyyy-MM-dd`; one day is both. */
export interface DayRange {
  from: string;
  to: string;
}

/** A form value as the days picked so far, `to` once there is a second; none when not days. */
export const pickedDays = (value: unknown): { from: string; to?: string } | null => {
  const parsed = z.object({ from: Day, to: Day.optional() }).safeParse(value);

  if (!parsed.success) return null;

  const { from, to } = parsed.data;

  return to && to < from ? { from: to, to: from } : parsed.data;
};

/** A form value as a range of days, or none: a range with only its first day ends that day. */
export const rangeOf = (value: unknown): DayRange | null => {
  const picked = pickedDays(value);

  return picked && { from: picked.from, to: picked.to ?? picked.from };
};

/** A phone number as stored: what was typed, without spaces, dashes or brackets. */
/** A phone number's `+` and digits; a lone `+`, which the picker leaves in an empty field, is none. */
const phoneOf = (text: string) => {
  const phone = text.replaceAll(/[\s\-()]/gu, '');

  return phone === '+' ? '' : phone;
};

/** What a phone number is: 8 to 16 digits after an optional +, as core checks one. */
const PHONE = /^\+?\d{8,16}$/u;

/**
 * A control's value as its type holds it: text, a yes/no, a list, a table, a file, a range of
 * days. A date and time is the member's local `yyyy-MM-ddTHH:mm`, from the saved ISO timestamp
 * or as typed.
 */
export const controlValue = (field: Field, value: unknown) => {
  switch (field.type) {
    case 'datetime':
      return typeof value === 'string' ? toLocalInput(value) : '';
    case 'boolean':
      return value === true;
    case 'multiselect':
    case 'checkbox':
    case 'products':
      return listOf(value);
    case 'spreadsheet':
      return tableOf(value);
    case 'file':
    case 'image':
      return oneFile(value);
    case 'gallery':
      return filesOf(value);
    case 'daterange':
      return rangeOf(value);
    default:
      return textOf(value);
  }
};

/** What the API stores for what the control holds; `undefined` when there is nothing. */
const storedValue = (field: Field, value: unknown): unknown => {
  const held = controlValue(field, value);

  if (field.type === 'number') {
    const text = textOf(held).trim();

    return text && Number.isFinite(Number(text)) ? Number(text) : undefined;
  }

  if (field.type === 'boolean') return held === true ? true : undefined;

  if (field.type === 'datetime') return fromLocalInput(textOf(held))?.toISOString();

  if (field.type === 'phone') return phoneOf(textOf(held)) || undefined;

  if (field.type === 'spreadsheet') {
    const table = trimTable(tableOf(held));

    return table.length ? table : undefined;
  }

  if (typeof held === 'string') return held.trim() ? held : undefined;

  if (Array.isArray(held)) return held.length ? held : undefined;

  return held ?? undefined;
};

/**
 * The values to save: the shown fields as their controls hold them, empty ones left out, and
 * every other saved value kept, so a group that stops showing loses nothing.
 */
export const customFieldsDataOf = (
  saved: CustomFieldValue[],
  shown: Field[],
  values: CustomValues,
): CustomFieldValue[] => {
  const shownIds = new Set(shown.map((field) => field.id));

  const changed = shown.flatMap((field) => {
    const value = storedValue(field, values[field.id]);

    return value === undefined ? [] : [{ field: field.id, value }];
  });

  return [...saved.filter((entry) => !shownIds.has(entry.field)), ...changed];
};

/** Whether the shown fields hold what `start` held: nothing to save when they do. */
export const sameValues = (shown: Field[], values: CustomValues, start: CustomValues) =>
  shown.every(
    (field) =>
      JSON.stringify(storedValue(field, values[field.id])) ===
      JSON.stringify(storedValue(field, start[field.id])),
  );

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

const isUrl = (text: string) => {
  try {
    return ['http:', 'https:'].includes(new URL(text).protocol);
  } catch {
    return false;
  }
};

/** Why a field's value can't be saved (English source text), or nothing. */
const problemOf = (field: Field, value: unknown) => {
  const stored = storedValue(field, value);
  const text = textOf(controlValue(field, value)).trim();

  if (field.type === 'number' && text && stored === undefined) return 'Enter a number.';

  // A required yes/no must be on, as a box readers have to tick.
  if (stored === undefined) return field.isRequired ? 'Fill this in.' : undefined;

  if (field.type === 'email' && !EMAIL.test(text)) return 'Enter an email address.';

  if (field.type === 'phone' && !PHONE.test(phoneOf(text))) return 'Enter a phone number.';

  if (field.type === 'url' && !isUrl(text)) return 'Enter a full address, like https://example.com';

  return undefined;
};

/** The shown fields that can't be saved, by field id, each with why (English source text). */
export const customProblems = (shown: Field[], values: CustomValues): Record<string, string> =>
  Object.fromEntries(
    shown.flatMap((field) => {
      const problem = problemOf(field, values[field.id]);

      return problem ? [[field.id, problem] as const] : [];
    }),
  );
