import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertDialog, RadioGroup } from 'erxes-ui';
import { useRef, useState } from 'react';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { useT } from '~/i18n/i18n.ts';
import { CATEGORY_TYPE } from '~/lib/records.ts';
import { useTerms } from '~/lib/terms.ts';
import { descendantsOf, flattenTree } from '~/lib/tree.ts';
import { useRemoveOptions } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';

/** A category the dialog moves to the trash. */
export interface Doomed {
  id: string;
  name: string;
}

type Children = 'lift' | 'trash';

/** The categories going, with those under them when they go too. */
const goingOf = (all: { id: string; parentId: string | null }[], ids: string[], kids: Children) =>
  kids === 'trash' ? new Set(ids.flatMap((id) => [...descendantsOf(all, id)])) : new Set(ids);

const Choice = ({ value, label }: { value: string; label: string }) => (
  <label className="flex cursor-pointer items-center gap-2 text-sm">
    <RadioGroup.Item value={value} />
    {label}
  </label>
);

/** Where the posts of the going categories go: nowhere else, or into one that stays. */
const PostsChoice = ({
  websiteId,
  going,
  postsTo,
  onChange,
}: {
  websiteId: string;
  going: Set<string>;
  postsTo: string | null;
  onChange: (postsTo: string | null) => void;
}) => {
  const t = useT();
  const { categories } = useTerms(websiteId);
  const staying = flattenTree(categories.filter((category) => !going.has(category.id)));
  const posts = categories.reduce((sum, c) => sum + (going.has(c.id) ? (c.postCount ?? 0) : 0), 0);

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">{t('Posts in it: {{total}}', { total: posts })}</p>
      <RadioGroup
        value={postsTo === null ? 'leave' : 'move'}
        onValueChange={(value) => onChange(value === 'move' ? (staying[0]?.id ?? null) : null)}
      >
        <Choice value="leave" label={t('Leave them without it')} />
        {staying.length > 0 && <Choice value="move" label={t('Move them to another category')} />}
      </RadioGroup>
      {postsTo !== null && (
        <ChoiceSelect
          label="Move them to"
          value={postsTo}
          choices={staying.map((row) => ({
            value: row.id,
            label: `${'— '.repeat(row.depth)}${row.name}`,
          }))}
          onChange={onChange}
        />
      )}
    </div>
  );
};

/** What happens to the categories under the going ones: up a level, or to the trash too. */
const ChildrenChoice = ({
  value,
  onChange,
}: {
  value: Children;
  onChange: (v: Children) => void;
}) => {
  const t = useT();

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">{t('The categories under it')}</p>
      <RadioGroup
        value={value}
        onValueChange={(next) => onChange(next === 'trash' ? 'trash' : 'lift')}
      >
        <Choice value="lift" label={t('Move them up a level')} />
        <Choice value="trash" label={t('Move them to the trash too')} />
      </RadioGroup>
    </div>
  );
};

/**
 * Asks where the posts of the categories go and what happens to the categories under them, then
 * moves them to the trash. A dialog rather than a plain confirm, since deleting has these two
 * choices; it changes nothing until "Move to trash".
 */
const CategoryDeleteDialog = ({
  websiteId,
  doomed,
  onDone,
}: {
  websiteId: string;
  doomed: Doomed[];
  onDone: (deleted: boolean) => void;
}) => {
  const t = useT();
  const queryClient = useQueryClient();
  const { categories } = useTerms(websiteId);
  const [postsTo, setPostsTo] = useState<string | null>(null);
  const [children, setChildren] = useState<Children>('lift');
  const ids = doomed.map((category) => category.id);
  const going = goingOf(categories, ids, children);

  const hasChildren = categories.some(
    (c) => c.parentId && ids.includes(c.parentId) && !ids.includes(c.id),
  );

  const removed = useRemoveOptions(orpc.categories.key(), CATEGORY_TYPE);

  const remove = useMutation(
    orpc.categories.removeMany.mutationOptions({
      onError: removed.onError,
      onSuccess: async (output, input) => {
        await removed.onSuccess(output, input);
        await queryClient.invalidateQueries({ queryKey: orpc.posts.key() });
        await queryClient.invalidateQueries({ queryKey: orpc.trash.key() });
        onDone(true);
      },
    }),
  );

  // A target that would go too, once the categories under it go, is no target.
  const target = postsTo && !going.has(postsTo) ? postsTo : null;

  return (
    <AlertDialog open onOpenChange={(open) => !open && onDone(false)}>
      <AlertDialog.Content>
        <AlertDialog.Header>
          <AlertDialog.Title>
            {doomed.length === 1
              ? t('Move “{{name}}” to the trash?', { name: doomed[0]?.name ?? '' })
              : t('Move {{total}} categories to the trash?', { total: doomed.length })}
          </AlertDialog.Title>
          <AlertDialog.Description>
            {t('It waits in the trash for 30 days. Restoring it does not move posts back.')}
          </AlertDialog.Description>
        </AlertDialog.Header>
        <PostsChoice websiteId={websiteId} going={going} postsTo={target} onChange={setPostsTo} />
        {hasChildren && <ChildrenChoice value={children} onChange={setChildren} />}
        <AlertDialog.Footer>
          <AlertDialog.Cancel>{t('Cancel')}</AlertDialog.Cancel>
          <AlertDialog.Action
            variant="destructive"
            disabled={remove.isPending || (postsTo !== null && target === null)}
            onClick={(event) => {
              // It closes once the categories are gone, not on the click.
              event.preventDefault();
              remove.mutate({ ids, postsTo: target, children });
            }}
          >
            {t('Move to trash')}
          </AlertDialog.Action>
        </AlertDialog.Footer>
      </AlertDialog.Content>
    </AlertDialog>
  );
};

/**
 * The delete dialog for a website's categories: `ask` opens it and resolves once they are in the
 * trash, or rejects when the member cancels; render `dialog` where the hook is used.
 */
export const useCategoryDelete = (websiteId: string | undefined) => {
  const [doomed, setDoomed] = useState<Doomed[] | null>(null);
  const settle = useRef<(deleted: boolean) => void>(undefined);

  const ask = (categories: Doomed[]) =>
    new Promise<void>((resolve, reject) => {
      settle.current = (deleted) => (deleted ? resolve() : reject(new Error('Cancelled')));
      setDoomed(categories);
    });

  const dialog = websiteId && doomed && (
    <CategoryDeleteDialog
      websiteId={websiteId}
      doomed={doomed}
      onDone={(deleted) => {
        setDoomed(null);
        settle.current?.(deleted);
      }}
    />
  );

  return { ask, dialog };
};
