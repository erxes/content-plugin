import { Textarea } from 'erxes-ui';
import { useState } from 'react';
import { ChoiceSelect } from '../../components/ChoiceSelect.tsx';
import { PageSection } from '../../components/ContentPage.tsx';
import { Field } from '../../components/Field.tsx';
import { listOf } from '../../lib/format.ts';
import { useT } from '../../lib/i18n.ts';
import type { Website } from '../../lib/types.ts';
import { SaveFooter } from './SaveFooter.tsx';
import { useSaveWebsite } from './useSaveWebsite.ts';

const POLICIES = [
  { value: 'open' as const, label: 'Every member with content access' },
  { value: 'assigned' as const, label: 'Only assigned members' },
];

/** Who may open the website. Owners always may. */
export const AccessSection = ({ website }: { website: Website }) => {
  const t = useT();
  const save = useSaveWebsite();
  const [accessPolicy, setAccessPolicy] = useState(website.accessPolicy);
  const [members, setMembers] = useState(website.memberIds.join('\n'));

  return (
    <PageSection title={t('Access')}>
      <form
        action={() => save.mutate({ id: website.id, accessPolicy, memberIds: listOf(members) })}
      >
        <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
          <Field label="Who can open it">
            <ChoiceSelect
              label="Who can open it"
              value={accessPolicy}
              choices={POLICIES}
              onChange={setAccessPolicy}
            />
          </Field>
          {accessPolicy === 'assigned' && (
            <Field
              id="website-members"
              label="Assigned members"
              description="Their user ids, one per line. Owners can always open it."
            >
              <Textarea
                id="website-members"
                rows={4}
                className="font-mono text-sm"
                value={members}
                onChange={(event) => setMembers(event.target.value)}
              />
            </Field>
          )}
        </div>
        <SaveFooter busy={save.isPending} />
      </form>
    </PageSection>
  );
};
