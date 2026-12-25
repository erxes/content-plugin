import { useState } from 'react';
import {
  type CustomFieldValue,
  type CustomValues,
  customChange,
  customProblems,
  groupFields,
  groupsFor,
  valuesOf,
} from '~/lib/customFields.ts';
import type { Owner } from '~/lib/fieldGroupRules.ts';
import { useFieldGroups } from '~/lib/useFieldGroups.ts';

/**
 * A side panel form's custom values: the groups that show on the record, what each field holds
 * and what Save found wrong with it. `check` gives the change to save, or null once it has shown
 * what is wrong.
 */
export const useCustomValues = ({
  websiteId,
  owner,
  saved,
}: {
  websiteId: string;
  owner: Owner;
  saved: CustomFieldValue[];
}) => {
  const groups = groupsFor(useFieldGroups(websiteId).groups, owner);
  const shown = groupFields(groups);
  const [values, setValues] = useState<CustomValues>(() => valuesOf(saved));
  const [errors, setErrors] = useState<Record<string, string>>({});

  return {
    groups,
    values,
    errors,
    set: (fieldId: string, value: unknown) => {
      setValues((current) => ({ ...current, [fieldId]: value }));
      setErrors(({ [fieldId]: _fixed, ...others }) => others);
    },
    check: () => {
      const problems = customProblems(shown, values);

      setErrors(problems);

      return Object.keys(problems).length ? null : customChange(saved, shown, values);
    },
  };
};
