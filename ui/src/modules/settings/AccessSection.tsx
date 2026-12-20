import { memberQueries } from '@erxes/core-contract/client';
import { useQuery } from '@tanstack/react-query';
import { memberName } from 'erxes-ui';
import { useWatch } from 'react-hook-form';
import { ChoiceField } from '~/components/FormFields.tsx';
import { PickField } from '~/components/ListFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import type { WebsiteSettingsValues } from './websiteSettings.ts';

const POLICIES = [
  { value: 'open', label: 'Every member with content access' },
  { value: 'assigned', label: 'Only assigned members' },
];

/** Who may open the website. Owners always may. */
export const AccessSection = () => {
  const team = useQuery(memberQueries.team);
  const policy = useWatch<WebsiteSettingsValues, 'accessPolicy'>({ name: 'accessPolicy' });

  const members = (team.data?.data ?? []).map((member) => ({
    value: member.id,
    label: memberName(member),
  }));

  return (
    <FormCard title="Permissions" description="Who can open the website. Owners always can.">
      <ChoiceField name="accessPolicy" label="Who can open it" choices={POLICIES} />
      {policy === 'assigned' && (
        <PickField
          name="memberIds"
          label="Assigned members"
          hint="Owners can always open it."
          items={members}
          placeholder="Pick members"
        />
      )}
    </FormCard>
  );
};
