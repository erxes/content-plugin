import { IconPlus, IconX } from '@tabler/icons-react';
import { Button } from 'erxes-ui';
import { FormSection } from '~/components/FormRow.tsx';
import { type Choice, ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { type TermKind, TermPicker } from '~/components/TermPicker.tsx';
import { useT } from '~/i18n/i18n.ts';
import {
  newRule,
  newRuleGroup,
  type Rule,
  type RuleDraft,
  type RuleGroupDraft,
  type RuleParam,
} from '~/lib/fieldGroupRules.ts';
import { useTerms } from '~/lib/terms.ts';

const PARAMS: Choice<RuleParam>[] = [
  { value: 'postType', label: 'Post type' },
  { value: 'postCategory', label: 'Post category' },
  { value: 'post', label: 'Post' },
  { value: 'page', label: 'Page' },
  { value: 'pageParent', label: 'Parent page' },
  { value: 'category', label: 'Category' },
  { value: 'categoryParent', label: 'Parent category' },
];

const OPERATORS: Choice<Rule['operator']>[] = [
  { value: 'is', label: 'is' },
  { value: 'isNot', label: 'is not' },
];

/** What a rule's value picks, for the params that name a record. */
const KIND_OF: Record<Exclude<RuleParam, 'postType'>, TermKind> = {
  post: 'post',
  postCategory: 'category',
  page: 'page',
  pageParent: 'page',
  category: 'category',
  categoryParent: 'category',
};

const RuleValue = ({
  websiteId,
  rule,
  onChange,
}: {
  websiteId: string;
  rule: RuleDraft;
  onChange: (value: string) => void;
}) => {
  const t = useT();
  const { types } = useTerms(websiteId);

  if (rule.param === 'postType') {
    return (
      <ChoiceSelect
        label="Value"
        value={rule.value}
        choices={[
          { value: 'post', label: 'Posts' },
          { value: 'page', label: 'Pages' },
          { value: 'category', label: 'Categories' },
          ...types.map((type) => ({ value: type.id, label: t(type.pluralLabel || type.label) })),
        ]}
        onChange={onChange}
      />
    );
  }

  return (
    <TermPicker
      label="Value"
      websiteId={websiteId}
      kind={KIND_OF[rule.param]}
      value={rule.value ? [rule.value] : []}
      onChange={(ids) => onChange(ids[0] ?? '')}
      placeholder="Pick one"
    />
  );
};

const RuleRow = ({
  websiteId,
  rule,
  onChange,
  onRemove,
}: {
  websiteId: string;
  rule: RuleDraft;
  onChange: (rule: RuleDraft) => void;
  onRemove: () => void;
}) => {
  const t = useT();

  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-center gap-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <ChoiceSelect
            label="Shows when"
            value={rule.param}
            choices={PARAMS}
            onChange={(param) => onChange({ ...newRule(param), key: rule.key })}
          />
        </div>
        <div className="flex w-28 shrink-0 flex-col">
          <ChoiceSelect
            label="Condition"
            value={rule.operator}
            choices={OPERATORS}
            onChange={(operator) => onChange({ ...rule, operator })}
          />
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t('Remove rule')}
          onClick={onRemove}
        >
          <IconX />
        </Button>
      </div>
      <RuleValue
        websiteId={websiteId}
        rule={rule}
        onChange={(value) => onChange({ ...rule, value })}
      />
    </li>
  );
};

/**
 * Where a field group shows, as in WordPress's ACF: it shows on a record that matches every
 * rule of one group. A group whose last rule goes goes with it.
 */
export const LocationRules = ({
  websiteId,
  groups,
  onChange,
}: {
  websiteId: string;
  groups: RuleGroupDraft[];
  onChange: (groups: RuleGroupDraft[]) => void;
}) => {
  const t = useT();

  const setGroup = (key: string, rules: RuleDraft[]) =>
    onChange(
      groups.flatMap((group) =>
        group.key !== key ? [group] : rules.length ? [{ key, rules }] : [],
      ),
    );

  return (
    <FormSection
      title={t('Shows on')}
      actions={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onChange([...groups, newRuleGroup()])}
        >
          <IconPlus />
          {t('Add rule group')}
        </Button>
      }
    >
      <p className="text-xs text-muted-foreground">
        {t(
          groups.length
            ? 'Shows on a record that matches every rule of one group.'
            : 'Shows nowhere until it has a rule.',
        )}
      </p>
      {groups.map((group, index) => (
        <section key={group.key} aria-label={t('Rule group {{n}}', { n: index + 1 })}>
          {index > 0 && <p className="py-1 text-xs font-medium text-muted-foreground">{t('or')}</p>}
          <ul className="flex flex-col gap-2 rounded-md border p-2">
            {group.rules.map((rule) => (
              <RuleRow
                key={rule.key}
                websiteId={websiteId}
                rule={rule}
                onChange={(next) =>
                  setGroup(
                    group.key,
                    group.rules.map((row) => (row.key === rule.key ? next : row)),
                  )
                }
                onRemove={() =>
                  setGroup(
                    group.key,
                    group.rules.filter((row) => row.key !== rule.key),
                  )
                }
              />
            ))}
            <li>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setGroup(group.key, [...group.rules, newRule()])}
              >
                <IconPlus />
                {t('and')}
              </Button>
            </li>
          </ul>
        </section>
      ))}
    </FormSection>
  );
};
