import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLiveSignal } from 'erxes-ui';
import { useEffect } from 'react';
import type { Inputs } from '~/lib/types.ts';
import { client, orpc, PLUGIN } from '~/orpc.ts';

/** What can be locked: `post` or `page`. */
export type Lockable = Inputs['locks']['lock']['objectType'];

/** The API frees a lock its editor hasn't renewed for a minute (`api/src/modules/locks/editors.ts`). */
const RENEW_MS = 20_000;

/**
 * Where the member stands on editing: `held`, or kept out by `userId`, who `tookOver` from them
 * or was editing before they came.
 */
interface LockState {
  held: boolean;
  userId: string;
  tookOver: boolean;
}

const listKey = (objectType: Lockable) =>
  objectType === 'post' ? orpc.posts.list.key() : orpc.pages.list.key();

/**
 * Holds a post or page while its editor is open, as WordPress does: renews the lock every 20 s
 * and when its lock changes, and frees it on leaving. `takeOver` moves another member's lock here.
 */
export const useEditLock = (objectType: Lockable, objectId: string) => {
  const queries = useQueryClient();
  const key = [PLUGIN, 'edit-lock', objectType, objectId];

  const settle = async (takeOver: boolean): Promise<LockState> => {
    const before = queries.getQueryData<LockState>(key);
    const answer = await client.locks.lock({ objectType, objectId, takeOver });

    if (answer.held !== (before?.held ?? false)) {
      void queries.invalidateQueries({ queryKey: listKey(objectType) });
    }

    return {
      held: answer.held,
      userId: answer.userId,
      // Kept out after holding it, or after being told so once: someone took it over.
      tookOver: !answer.held && (before?.held === true || before?.tookOver === true),
    };
  };

  const query = useQuery({
    queryKey: key,
    queryFn: () => settle(false),
    refetchInterval: (current) => (current.state.data?.held ? RENEW_MS : false),
    refetchOnWindowFocus: (current) => current.state.data?.held ?? false,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  const takeOver = useMutation({
    mutationFn: () => settle(true),
    onSuccess: (state) => queries.setQueryData(key, state),
  });

  const { mutate: unlock } = useMutation(orpc.locks.unlock.mutationOptions());

  useEffect(() => () => unlock({ objectType, objectId }), [objectType, objectId, unlock]);

  // Someone taking it over is known at once, not at the next renewal.
  useLiveSignal(PLUGIN, `${objectType}-lock.${objectId}`, () => {
    if (query.data?.held) void query.refetch();
  });

  return { lock: query.data, takeOver: () => takeOver.mutate() };
};

/** How long a lock outlives its editor's last renewal: a closed tab never frees it. */
const LOCK_LAPSE_MS = 60_000;

/**
 * Keeps a list's "is editing" labels current: refetches when someone opens, takes over or
 * leaves one of the website's posts or pages, and each minute while one shows, for closed tabs.
 */
export const useListEditors = (
  objectType: Lockable,
  websiteId: string,
  rows: { editingBy: string | null }[],
  refetch: () => unknown,
) => {
  const showing = rows.some((row) => row.editingBy);

  useLiveSignal(PLUGIN, `${objectType}-locks.${websiteId}`, () => void refetch());

  useEffect(() => {
    if (!showing) return undefined;

    const timer = setInterval(() => void refetch(), LOCK_LAPSE_MS);

    return () => clearInterval(timer);
  }, [showing, refetch]);
};
