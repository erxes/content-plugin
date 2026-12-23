import type { Outputs } from './types.ts';

/** Where a field group shows: it shows where every rule of one of these groups holds. */
export type Rules = Outputs['fieldGroups']['get']['rules'];

export type Rule = Rules[number][number];

export type RuleParam = Rule['param'];

/** What a field group can show on, as the website API decides it; a new record has no id yet. */
export type Owner =
  | { kind: 'post'; id?: string; type: string; categoryIds: string[] }
  | { kind: 'page'; id?: string; parentId: string | null }
  | { kind: 'category'; id?: string; parentId: string | null };

const hits = ({ param, value }: Rule, owner: Owner) => {
  switch (param) {
    case 'postType':
      return (owner.kind === 'post' ? owner.type : owner.kind) === value;
    case 'post':
      return owner.kind === 'post' && owner.id === value;
    case 'postCategory':
      return owner.kind === 'post' && owner.categoryIds.includes(value);
    case 'page':
      return owner.kind === 'page' && owner.id === value;
    case 'pageParent':
      return owner.kind === 'page' && owner.parentId === value;
    case 'category':
      return owner.kind === 'category' && owner.id === value;
    case 'categoryParent':
      return owner.kind === 'category' && owner.parentId === value;
  }
};

/** Whether rules show their group on the record, as the API's own match does. */
export const rulesShowOn = (rules: Rules, owner: Owner) =>
  rules.some((group) => group.every((rule) => (rule.operator === 'is') === hits(rule, owner)));

/** A rule as the form holds it, keyed so its row keeps its state when another goes. */
export interface RuleDraft extends Rule {
  key: string;
}

export interface RuleGroupDraft {
  key: string;
  rules: RuleDraft[];
}

export const newRule = (param: RuleParam = 'postType'): RuleDraft => ({
  key: crypto.randomUUID(),
  param,
  operator: 'is',
  value: param === 'postType' ? 'post' : '',
});

export const newRuleGroup = (): RuleGroupDraft => ({
  key: crypto.randomUUID(),
  rules: [newRule()],
});

export const rulesDraftOf = (rules: Rules): RuleGroupDraft[] =>
  rules.map((group) => ({
    key: crypto.randomUUID(),
    rules: group.map((rule) => ({ ...rule, key: crypto.randomUUID() })),
  }));

/** What the API takes: rules still without a value left out, and the groups they empty. */
export const rulesOf = (groups: RuleGroupDraft[]): Rules =>
  groups
    .map((group) =>
      group.rules
        .filter((rule) => rule.value)
        .map(({ param, operator, value }) => ({ param, operator, value })),
    )
    .filter((group) => group.length > 0);
