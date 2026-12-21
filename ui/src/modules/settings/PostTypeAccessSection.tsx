import { memberQueries } from '@erxes/core-contract/client';
import { IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, memberName, Skeleton } from 'erxes-ui';
import { useState } from 'react';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { MultiPick, type PickItem } from '~/components/MultiPick.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useErrorToast } from '~/lib/errors.ts';
import { useTerms } from '~/lib/terms.ts';
import { orpc } from '~/orpc.ts';

/** Saves a member's post types at once; none lifts their limit. */
const useSetAccess = () => {
  const queryClient = useQueryClient();

  return useMutation(
    orpc.postTypeAccess.set.mutationOptions({
      onError: useErrorToast(),
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.postTypeAccess.key() }),
    }),
  );
};

/** A member to limit, and their first post types. */
const AddMember = ({
  websiteId,
  members,
  types,
}: {
  websiteId: string;
  members: PickItem[];
  types: PickItem[];
}) => {
  const t = useT();
  const [userId, setUserId] = useState('');
  const [typeIds, setTypeIds] = useState<string[]>([]);
  const save = useSetAccess();

  return (
    <div className="flex flex-col gap-2 rounded-md border border-dashed p-3 sm:flex-row sm:items-start">
      <div className="sm:w-56 sm:shrink-0">
        <ChoiceSelect
          label="Member"
          value={userId}
          choices={members}
          onChange={setUserId}
          placeholder="Pick a member"
        />
      </div>
      <MultiPick
        label="Post types"
        className="min-w-0 flex-1"
        items={types}
        value={typeIds}
        onChange={setTypeIds}
        placeholder="Pick their post types"
      />
      <Button
        type="button"
        disabled={!userId || !typeIds.length || save.isPending}
        onClick={() =>
          save.mutate(
            { websiteId, userId, typeIds },
            {
              onSuccess: () => {
                setUserId('');
                setTypeIds([]);
              },
            },
          )
        }
      >
        {t('Limit')}
      </Button>
    </div>
  );
};

/**
 * Members limited to some of the website's post types, such as a video editor: each sees and
 * works on only posts of those types. Each change saves at once.
 */
export const PostTypeAccessSection = ({ websiteId }: { websiteId: string }) => {
  const t = useT();
  const save = useSetAccess();
  const team = useQuery(memberQueries.team);
  const assigned = useQuery(orpc.postTypeAccess.list.queryOptions({ input: { websiteId } }));
  const { types } = useTerms(websiteId);

  const items = [
    { value: 'post', label: t('Post') },
    ...types.map((type) => ({ value: type.id, label: type.label })),
  ];

  const nameOf = new Map((team.data?.data ?? []).map((member) => [member.id, memberName(member)]));
  const rows = assigned.data ?? [];
  const limited = new Set(rows.map((row) => row.userId));

  // Owners are never limited, so they aren't offered.
  const members = (team.data?.data ?? [])
    .filter((member) => member.role !== 'owner' && !limited.has(member.id))
    .map((member) => ({ value: member.id, label: memberName(member) }));

  return (
    <FormCard
      title="Post types by member"
      description="Limit a member to some post types. They see, write, edit and delete only posts of those types, as far as their role allows. Owners are never limited."
    >
      {assigned.isPending ? (
        <Skeleton className="h-16" />
      ) : (
        <ul className="divide-y rounded-md border">
          {rows.map((row) => (
            <li
              key={row.userId}
              className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-3"
            >
              <span className="truncate text-sm font-medium sm:w-56 sm:shrink-0">
                {nameOf.get(row.userId) ?? t('A team member')}
              </span>
              <MultiPick
                label="Post types"
                className="min-w-0 flex-1"
                items={items}
                value={row.typeIds}
                onChange={(typeIds) => {
                  // Taking out the last type would lift the limit: that is the button's job.
                  if (typeIds.length) save.mutate({ websiteId, userId: row.userId, typeIds });
                }}
                placeholder="No post types: no posts"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                title={t('Lift the limit')}
                aria-label={t('Lift the limit')}
                disabled={save.isPending}
                onClick={() => save.mutate({ websiteId, userId: row.userId, typeIds: [] })}
              >
                <IconTrash />
              </Button>
            </li>
          ))}
          {!rows.length && (
            <li className="p-3 text-sm text-muted-foreground">
              {t('No member is limited: everyone sees every post type.')}
            </li>
          )}
        </ul>
      )}
      <AddMember websiteId={websiteId} members={members} types={items} />
    </FormCard>
  );
};
