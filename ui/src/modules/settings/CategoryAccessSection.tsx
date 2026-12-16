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
import { orpc } from '~/orpc.ts';

/** Saves a member's categories at once; none lifts their limit. */
const useSetAccess = () => {
  const queryClient = useQueryClient();

  return useMutation(
    orpc.categoryAccess.set.mutationOptions({
      onError: useErrorToast(),
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.categoryAccess.list.key() }),
    }),
  );
};

/** A member to limit, and their first categories. */
const AddMember = ({
  websiteId,
  members,
  categories,
}: {
  websiteId: string;
  members: PickItem[];
  categories: PickItem[];
}) => {
  const t = useT();
  const [userId, setUserId] = useState('');
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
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
        label="Categories"
        className="min-w-0 flex-1"
        items={categories}
        value={categoryIds}
        onChange={setCategoryIds}
        placeholder="Pick their categories"
      />
      <Button
        type="button"
        disabled={!userId || !categoryIds.length || save.isPending}
        onClick={() =>
          save.mutate(
            { websiteId, userId, categoryIds },
            {
              onSuccess: () => {
                setUserId('');
                setCategoryIds([]);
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
 * Members limited to some of the website's categories, such as regional editors: each sees only
 * their categories' posts and their own, and files posts only in them. Each change saves at once.
 */
export const CategoryAccessSection = ({ websiteId }: { websiteId: string }) => {
  const t = useT();
  const save = useSetAccess();
  const team = useQuery(memberQueries.team);
  const assigned = useQuery(orpc.categoryAccess.list.queryOptions({ input: { websiteId } }));
  const list = useQuery(orpc.categories.list.queryOptions({ input: { websiteId, perPage: 1000 } }));

  const nameOf = new Map((team.data?.data ?? []).map((member) => [member.id, memberName(member)]));

  const categories = (list.data?.categories ?? []).map((category) => ({
    value: category.id,
    label: category.name,
  }));

  const rows = assigned.data ?? [];
  const limited = new Set(rows.map((row) => row.userId));

  // Owners are never limited, so they aren't offered.
  const members = (team.data?.data ?? [])
    .filter((member) => member.role !== 'owner' && !limited.has(member.id))
    .map((member) => ({ value: member.id, label: memberName(member) }));

  return (
    <FormCard
      title="Categories by member"
      description="Limit a member, such as a regional editor or a journalist, to some categories and their subcategories. They see only those categories' posts and their own, and file posts only in them. Owners are never limited."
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
                label="Categories"
                className="min-w-0 flex-1"
                items={categories}
                value={row.categoryIds}
                onChange={(categoryIds) => {
                  // Taking out the last category would lift the limit: that is the button's job.
                  if (categoryIds.length)
                    save.mutate({ websiteId, userId: row.userId, categoryIds });
                }}
                placeholder="No categories: only their own posts"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                title={t('Lift the limit')}
                aria-label={t('Lift the limit')}
                disabled={save.isPending}
                onClick={() => save.mutate({ websiteId, userId: row.userId, categoryIds: [] })}
              >
                <IconTrash />
              </Button>
            </li>
          ))}
          {!rows.length && (
            <li className="p-3 text-sm text-muted-foreground">
              {t('No member is limited: everyone sees every category.')}
            </li>
          )}
        </ul>
      )}
      <AddMember websiteId={websiteId} members={members} categories={categories} />
    </FormCard>
  );
};
