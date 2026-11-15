import { memberQueries } from '@erxes/core-contract/client';
import { IconLock, IconUsers } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { memberName } from 'erxes-ui';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { PageSection } from '~/components/ContentPage.tsx';
import { FormRow } from '~/components/FormSheet.tsx';
import { MultiPick } from '~/components/MultiPick.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { SettingsForm } from './useSettingsDraft.ts';

const POLICIES = [
  { value: 'open' as const, label: 'Every member with content access' },
  { value: 'assigned' as const, label: 'Only assigned members' },
];

/** Who may open the website. Owners always may. */
export const AccessSection = ({ form }: { form: SettingsForm }) => {
  const t = useT();
  const team = useQuery(memberQueries.team);
  const members = (team.data?.data ?? []).map((member) => ({
    value: member.id,
    label: memberName(member),
  }));

  return (
    <PageSection title={t('Access')}>
      <FormRow label="Who can open it" icon={IconLock}>
        <ChoiceSelect
          label="Who can open it"
          value={form.draft.accessPolicy}
          choices={POLICIES}
          onChange={(accessPolicy) => form.set({ accessPolicy })}
        />
      </FormRow>
      {form.draft.accessPolicy === 'assigned' && (
        <FormRow
          id="website-members"
          label="Assigned members"
          icon={IconUsers}
          hint="Owners can always open it."
        >
          <MultiPick
            id="website-members"
            items={members}
            value={form.draft.memberIds}
            onChange={(memberIds) => form.set({ memberIds })}
            placeholder="Pick members"
          />
        </FormRow>
      )}
    </PageSection>
  );
};
