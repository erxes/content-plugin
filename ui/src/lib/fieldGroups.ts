import { newRuleGroup, type RuleGroupDraft, rulesDraftOf, rulesOf } from './fieldGroupRules.ts';
import type { Outputs } from './types.ts';

export type FieldGroup = Outputs['fieldGroups']['list'][number];

type FieldType = FieldGroup['fields'][number]['type'];

export const FIELD_TYPES: FieldType[] = [
  'text',
  'textarea',
  'number',
  'date',
  'datetime',
  'daterange',
  'boolean',
  'select',
  'multiselect',
  'radio',
  'checkbox',
  'email',
  'phone',
  'url',
  'color',
  'file',
  'image',
  'gallery',
  'richtext',
  'spreadsheet',
  'products',
  'posts',
  'pages',
  'repeater',
];

const isFieldType = (type: FieldType): type is FieldType => FIELD_TYPES.includes(type);

/** What a repeater's rows may hold: anything but another repeater. */
export const isRowType = (type: FieldType): type is RowField['type'] => type !== 'repeater';

/** Types whose values come from a fixed list. */
export const hasOptions = (type: FieldType) =>
  type === 'select' || type === 'multiselect' || type === 'radio' || type === 'checkbox';

export interface FieldDraft {
  id?: string;
  label: string;
  code: string;
  type: FieldType;
  isRequired: boolean;
  /** One option per line. */
  options: string;
  /** What each row of a repeater holds. */
  fields: FieldDraft[];
}

export interface GroupDraft {
  label: string;
  code: string;
  rules: RuleGroupDraft[];
  fields: FieldDraft[];
}

/** A code websites can read a value by: `Release date` → `release_date`. */
export const codeOf = (label: string) =>
  label
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, '_')
    .replaceAll(/^_+|_+$/gu, '');

type RowField = FieldGroup['fields'][number]['fields'][number];

const fieldDraftOf = (field: RowField | FieldGroup['fields'][number]): FieldDraft => ({
  id: field.id,
  label: field.label,
  code: field.code,
  type: field.type,
  isRequired: field.isRequired,
  options: field.options.join('\n'),
  fields: [],
});

export const groupDraftOf = (group?: FieldGroup): GroupDraft => ({
  label: group?.label ?? '',
  code: group?.code ?? '',
  rules: group ? rulesDraftOf(group.rules) : [newRuleGroup()],
  fields: (group?.fields ?? []).map((field) => ({
    ...fieldDraftOf(field),
    fields: field.fields.map(fieldDraftOf),
  })),
});

/** Options typed one per line or separated by commas, each once; one may hold spaces. */
const optionsOf = (typed: string) => [
  ...new Set(
    typed
      .split(/[\n,]/u)
      .map((option) => option.trim())
      .filter(Boolean),
  ),
];

/** The labelled fields as the API takes them; `types` is what they may be. */
const fieldsOf = <T extends FieldType>(
  fields: FieldDraft[],
  isType: (type: FieldType) => type is T,
) =>
  fields.flatMap(({ type, ...field }) =>
    field.label.trim() && isType(type)
      ? [
          {
            ...(field.id ? { id: field.id } : {}),
            label: field.label.trim(),
            code: field.code.trim() || codeOf(field.label),
            type,
            isRequired: field.isRequired,
            options: hasOptions(type) ? optionsOf(field.options) : [],
            rows: field.fields,
          },
        ]
      : [],
  );

/** What the API takes: codes filled from labels, options only where the type has them. */
export const groupFieldsOf = (draft: GroupDraft) => ({
  label: draft.label.trim(),
  code: draft.code.trim() || codeOf(draft.label),
  rules: rulesOf(draft.rules),
  fields: fieldsOf(draft.fields, isFieldType).map(({ rows, ...field }) => ({
    ...field,
    fields:
      field.type === 'repeater'
        ? fieldsOf(rows, isRowType).map(({ rows: _none, ...rowField }) => rowField)
        : [],
  })),
});
