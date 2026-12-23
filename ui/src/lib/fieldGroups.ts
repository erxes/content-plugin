import { newRuleGroup, type RuleGroupDraft, rulesDraftOf, rulesOf } from './fieldGroupRules.ts';
import { listOf } from './format.ts';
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
];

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

export const groupDraftOf = (group?: FieldGroup): GroupDraft => ({
  label: group?.label ?? '',
  code: group?.code ?? '',
  rules: group ? rulesDraftOf(group.rules) : [newRuleGroup()],
  fields: (group?.fields ?? []).map((field) => ({
    id: field.id,
    label: field.label,
    code: field.code,
    type: field.type,
    isRequired: field.isRequired,
    options: field.options.join('\n'),
  })),
});

/** What the API takes: codes filled from labels, options only where the type has them. */
export const groupFieldsOf = (draft: GroupDraft) => ({
  label: draft.label.trim(),
  code: draft.code.trim() || codeOf(draft.label),
  rules: rulesOf(draft.rules),
  fields: draft.fields
    .filter((field) => field.label.trim())
    .map((field) => ({
      ...(field.id ? { id: field.id } : {}),
      label: field.label.trim(),
      code: field.code.trim() || codeOf(field.label),
      type: field.type,
      isRequired: field.isRequired,
      options: hasOptions(field.type) ? listOf(field.options.replaceAll(',', '\n')) : [],
    })),
});
