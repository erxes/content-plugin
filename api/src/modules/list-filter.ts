import type { ConditionGroup, ConditionRule } from '@erxes/core-contract';
import { text } from '@erxes/plugin-sdk/filter';

/** The one language a rule names: "is" it, or "is any of" a list holding only it. */
const oneLanguage = (rule: ConditionRule) => {
  if (rule.op === 'eq') return text(rule.value);

  if (rule.op === 'in' && Array.isArray(rule.value) && rule.value.length === 1) {
    return text(rule.value[0]);
  }

  return undefined;
};

/**
 * The reading language a list's filter picks (`subject.language` is), and the rest of its
 * rules. It is no column: the list shows its rows' text in that language. Only a top-level rule
 * of an all-of filter naming one language picks it, "is" or the filter menu's own "is any of";
 * anywhere else the path is refused like any unknown one.
 */
export const takeLanguage = (
  group: ConditionGroup | undefined,
): { language?: string; rest?: ConditionGroup } => {
  if (!group || group.match === 'any') return { rest: group };

  const rule = group.rules.find(
    (part): part is ConditionRule =>
      !('rules' in part) && part.path === 'subject.language' && oneLanguage(part) !== undefined,
  );

  if (!rule) return { rest: group };

  const rules = group.rules.filter((part) => part !== rule);

  return { language: oneLanguage(rule), rest: rules.length ? { ...group, rules } : undefined };
};

/**
 * Whether the filter asks only for `value` on `path`: a top-level "is" or "is any of" rule of an
 * all-of filter that names it alone. The post list reads the Trash for the `deleted` stage.
 */
export const asksOnly = (group: ConditionGroup | undefined, path: string, value: string) =>
  group?.match === 'all' &&
  group.rules.some(
    (part) =>
      !('rules' in part) &&
      part.path === path &&
      ((part.op === 'eq' && part.value === value) ||
        (part.op === 'in' &&
          Array.isArray(part.value) &&
          part.value.length === 1 &&
          part.value[0] === value)),
  );
