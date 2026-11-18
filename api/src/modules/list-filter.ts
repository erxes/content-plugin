import type { ConditionGroup, ConditionRule } from '@erxes/core-contract';
import { text } from '@erxes/plugin-sdk/filter';

/**
 * The reading language a list's filter picks (`subject.language` is), and the rest of its
 * rules. It is no column: the list shows its rows' text in that language. Only a top-level
 * "is" rule of an all-of filter picks it; anywhere else the path is refused like any unknown one.
 */
export const takeLanguage = (
  group: ConditionGroup | undefined,
): { language?: string; rest?: ConditionGroup } => {
  if (!group || group.match === 'any') return { rest: group };

  const rule = group.rules.find(
    (part): part is ConditionRule =>
      !('rules' in part) && part.path === 'subject.language' && part.op === 'eq',
  );

  if (!rule) return { rest: group };

  const rules = group.rules.filter((part) => part !== rule);

  return { language: text(rule.value), rest: rules.length ? { ...group, rules } : undefined };
};
