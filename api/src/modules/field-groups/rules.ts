import { type SQL, sql } from 'drizzle-orm';
import type { RuleParam } from '#/db/enums.ts';
import { fieldGroups } from '#/db/schema/pages.ts';
import type { FieldGroupRule, FieldGroupRules } from '#/db/schema/shapes.ts';

/** A record a field group may show on, with what its rules look at. */
export type RuleTarget =
  | { kind: 'post'; id: string; type: string; categoryIds: string[] }
  | { kind: 'page'; id: string; parentId: string | null }
  | { kind: 'category'; id: string; parentId: string | null };

const hits = ({ param, value }: FieldGroupRule, target: RuleTarget) => {
  switch (param) {
    case 'postType':
      return (target.kind === 'post' ? target.type : target.kind) === value;
    case 'post':
      return target.kind === 'post' && target.id === value;
    case 'postCategory':
      return target.kind === 'post' && target.categoryIds.includes(value);
    case 'page':
      return target.kind === 'page' && target.id === value;
    case 'pageParent':
      return target.kind === 'page' && target.parentId === value;
    case 'category':
      return target.kind === 'category' && target.id === value;
    case 'categoryParent':
      return target.kind === 'category' && target.parentId === value;
  }
};

/**
 * Whether a field group with these rules shows on the record: every rule of one of its groups
 * holds. As in ACF, a rule about another kind of record does not hold, and its `isNot` does.
 */
export const showsOn = (rules: FieldGroupRules, target: RuleTarget) =>
  rules.some((group) => group.every((rule) => (rule.operator === 'is') === hits(rule, target)));

/** The field groups with an `is` rule on one of `params` for `value`. */
export const namedIn = (params: RuleParam[], value: string | undefined): SQL | undefined => {
  if (value === undefined) return undefined;

  const named = params.map(
    (param) =>
      sql`${fieldGroups.rules} @> ${JSON.stringify([[{ param, operator: 'is', value }]])}::jsonb`,
  );

  return sql`(${sql.join(named, sql` or `)})`;
};

/** The values of a group's `is` rules on `param`, such as the post types it names. */
export const namedValues = (param: RuleParam) =>
  sql<
    string[]
  >`array(select r ->> 'value' from jsonb_array_elements(${fieldGroups.rules}) g, jsonb_array_elements(g) r where r ->> 'param' = ${param} and r ->> 'operator' = 'is')`;
