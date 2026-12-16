import { memberQueries } from '@erxes/core-contract/client';
import { useQuery } from '@tanstack/react-query';
import { Badge, memberName, Skeleton } from 'erxes-ui';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { MultiPick } from '~/components/MultiPick.tsx';
import { useT } from '~/i18n/i18n.ts';
import { languageName } from '~/lib/format.ts';
import type { Website } from '~/lib/types.ts';
import { useRoleName, useRoles, useSetMember, useTeam } from './team.ts';

/** The role choice that takes a member's content role away. */
const NONE = 'none';

type CoreMember = NonNullable<ReturnType<typeof useCoreTeam>['data']>['data'][number];

const useCoreTeam = () => useQuery(memberQueries.team);

/** One member: their role, saved at once, and the languages they write in. */
const MemberRow = ({
  member,
  languages,
}: {
  member: CoreMember;
  languages: { value: string; label: string }[];
}) => {
  const t = useT();
  const roleName = useRoleName();
  const { roles } = useRoles();
  const { places } = useTeam();
  const save = useSetMember();
  const place = places.get(member.id);

  const set = (roleId: string, picked: string[]) =>
    save.mutate({ userId: member.id, roleId: roleId === NONE ? null : roleId, languages: picked });

  return (
    <li className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-3">
      <div className="min-w-0 sm:w-56 sm:shrink-0">
        <span className="block truncate text-sm font-medium">{memberName(member)}</span>
        {member.email && (
          <span className="block truncate text-xs text-muted-foreground">{member.email}</span>
        )}
      </div>
      {member.role === 'owner' ? (
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          <Badge variant="secondary">{t('Owner')}</Badge>
          {t('Can do everything, in every language.')}
        </span>
      ) : (
        <>
          <div className="sm:w-60 sm:shrink-0">
            <ChoiceSelect
              label="Role"
              value={place?.roleId ?? NONE}
              choices={[
                { value: NONE, label: 'No content role' },
                ...roles.map((role) => ({ value: role.id, label: roleName(role) })),
              ]}
              onChange={(roleId) => set(roleId, place?.languages ?? [])}
            />
          </div>
          {place && (
            <MultiPick
              label="Languages"
              className="min-w-0 flex-1"
              items={languages}
              value={place.languages}
              onChange={(picked) => set(place.roleId, picked)}
              placeholder="Every language"
            />
          )}
        </>
      )}
    </li>
  );
};

/**
 * Who may do what in content: each of core's team members with their content role and the
 * languages they write in, on every website. Each change saves at once. Owners can do everything.
 */
export const MembersSection = ({ website }: { website: Website }) => {
  const team = useCoreTeam();
  const { loading } = useTeam();

  const languages = [...new Set([website.language, ...website.languages])].map((code) => ({
    value: code,
    label: languageName(code),
  }));

  return (
    <FormCard
      title="Members"
      description="Each member's role and the languages they write in, on every website. A member without a content role can't open content. Roles says what each role may do."
    >
      {team.isPending || loading ? (
        <Skeleton className="h-40" />
      ) : (
        <ul className="divide-y rounded-md border">
          {(team.data?.data ?? []).map((member) => (
            <MemberRow key={member.id} member={member} languages={languages} />
          ))}
        </ul>
      )}
    </FormCard>
  );
};
