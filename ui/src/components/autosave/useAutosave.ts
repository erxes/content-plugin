import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';
import type { Outputs } from '~/lib/types.ts';
import { client, orpc } from '~/orpc.ts';

/** How long after the first unsaved change a copy of the form goes to the server. */
const KEEP_AFTER_MS = 3000;

/** The editor a copy belongs to; `objectId` is null for a post or page not saved yet. */
export interface Editor {
  websiteId: string;
  objectType: 'post' | 'page';
  objectId: string | null;
  language: string;
}

type Kept = NonNullable<Outputs['autosaves']['get']>;

/**
 * Keeps a copy of what the member types on the server until they save it, for them alone, so a
 * closed tab or a dead battery loses at most seconds. `found` is the copy an earlier visit left,
 * to restore or discard; nothing is kept over it before the member decides.
 */
export const useAutosave = (editor: Editor, enabled: boolean) => {
  // A new record has no id for its copy to go by, so this visit to the editor makes one, or takes
  // the key of the copy it restored.
  const [ownKey] = useState(() => crypto.randomUUID());
  const [restoredKey, setRestoredKey] = useState<string | null>(null);
  const key = restoredKey ?? editor.objectId ?? ownKey;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [decided, setDecided] = useState(false);
  const [keptAt, setKeptAt] = useState<Date | null>(null);

  const earlier = useQuery({
    ...orpc.autosaves.get.queryOptions({ input: editor }),
    enabled,
    // Read once as the editor opens: what this visit keeps is not an earlier one's.
    staleTime: Infinity,
    gcTime: 0,
  });

  const { mutate: send } = useMutation(
    orpc.autosaves.save.mutationOptions({
      // One at a time, in order, so an older copy never lands on a newer one.
      scope: { id: `autosave-${ownKey}` },
      retry: 2,
      onSuccess: ({ updatedAt }) => setKeptAt(updatedAt),
    }),
  );

  const { mutate: drop, mutateAsync: dropNow } = useMutation({
    scope: { id: `autosave-${ownKey}` },
    mutationFn: (dropped: string) =>
      client.autosaves.discard({
        objectType: editor.objectType,
        language: editor.language,
        key: dropped,
      }),
    onSuccess: () => setKeptAt(null),
  });

  const found = decided ? null : (earlier.data ?? null);

  // What the timer below reads as it goes off, seconds after the change that set it.
  const now = { key, editor, looking: earlier.isPending, blocked: found !== null };
  const latest = useRef(now);

  useEffect(() => {
    latest.current = now;
  });

  useEffect(() => () => clearTimeout(timer.current), []);

  /** Keeps what `read` gives a few seconds on, once however often it is asked meanwhile. */
  const keepSoon = (read: () => Kept['data']) => {
    if (!enabled || timer.current) return;

    timer.current = setTimeout(() => {
      timer.current = undefined;

      const at = latest.current;

      if (at.looking) keepSoon(read);
      // Offline, the next change tries again; the form still holds everything.
      else if (!at.blocked) send({ ...at.editor, key: at.key, data: read() });
    }, KEEP_AFTER_MS);
  };

  /** Drops the copy: the form is saved, or back as it was. */
  const forget = async () => {
    clearTimeout(timer.current);
    timer.current = undefined;

    // The save it follows went through, so a copy that stays behind must not report it as failed.
    if (enabled) await Promise.allSettled([dropNow(key)]);
  };

  return {
    found,
    keptAt,
    keepSoon,
    forget,
    /** Takes the earlier copy: what is typed on is kept under the same key. */
    restore: () => {
      setRestoredKey(found?.key ?? null);
      setDecided(true);
    },
    discard: () => {
      setDecided(true);

      if (found) drop(found.key);
    },
  };
};

export type Autosave = ReturnType<typeof useAutosave>;

/** Hands the form's values to the autosave as they change, and drops the copy when undone. */
export const useKeepForm = <V extends FieldValues, O>(
  form: UseFormReturn<V, unknown, O>,
  autosave: Autosave,
) => {
  const latest = useRef(autosave);

  useEffect(() => {
    latest.current = autosave;
  });

  useEffect(
    () =>
      form.subscribe({
        formState: { values: true, isDirty: true },
        callback: ({ isDirty }) => {
          if (isDirty ?? form.formState.isDirty) latest.current.keepSoon(() => form.getValues());
          else if (latest.current.keptAt) void latest.current.forget();
        },
      }),
    [form],
  );
};
