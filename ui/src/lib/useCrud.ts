import { type Query, useQueryClient } from '@tanstack/react-query';
import { useConfirm, useOpenRecord, useToast } from 'erxes-ui';
import { z } from 'zod';
import { useErrorToast } from './errors.ts';
import { useT } from '~/i18n/i18n.ts';

/** What every list's mutations share: errors as toasts, a refresh after, and a delete prompt. */
export const useCrud = (queryKey: readonly unknown[]) => {
  const t = useT();
  const queryClient = useQueryClient();
  const { confirm } = useConfirm();
  const { toast } = useToast();

  const onError = useErrorToast();
  const onSuccess = () => queryClient.invalidateQueries({ queryKey });

  return {
    onError,
    onSuccess,
    /**
     * A panel form's create and update options: a toast says it saved, as the record pages' do.
     * A new record opens in the form's place before the lists refresh: opened after, it would
     * replace whatever draft the member opened next.
     */
    saveOptions: (onSaved?: (id: string) => void) => ({
      onError,
      onSuccess: (saved: { id: string }) => {
        toast({ title: t('Saved') });
        onSaved?.(saved.id);

        return onSuccess();
      },
    }),
    confirmDelete: (name: string, description?: string) =>
      confirm({
        message: t('Delete “{{name}}”?', { name }),
        options: {
          ...(description ? { description: t(description) } : {}),
          okLabel: t('Delete'),
          variants: { ok: 'destructive' },
        },
      }),
    /** Asks before a move to the Trash whose effects a restore does not undo. */
    confirmTrash: (name: string, description: string) =>
      confirm({
        message: t('Move “{{name}}” to the trash?', { name }),
        options: {
          description: t(description),
          okLabel: t('Move to trash'),
          variants: { ok: 'destructive' },
        },
      }),
  };
};

/**
 * Whether a panel form is saving. A create that succeeded counts until core puts the new record
 * in the form's place: Escape would ask to discard saved work, and Enter would create it again.
 */
export const savingOf = (
  create: { isPending: boolean; isSuccess: boolean },
  update?: { isPending: boolean },
) => create.isPending || create.isSuccess || Boolean(update?.isPending);

/** A query's key as oRPC writes it for one record: `[path, { input: { id } }]`. */
const OneRecord = z.tuple([z.unknown(), z.object({ input: z.object({ id: z.string() }) })]);

type Removed = { id: string } | { ids: string[] };

const idsOf = (input: Removed) => ('ids' in input ? input.ids : [input.id]);

/**
 * A delete's options: the deleted records leave core's side panel, shown or behind Back, and
 * every other query under `queryKey` refreshes. The deleted records' own reads are left alone,
 * so a panel still closing never asks for them again.
 */
export const useRemoveOptions = (queryKey: readonly unknown[], contentType: string) => {
  const queryClient = useQueryClient();
  const { dismiss } = useOpenRecord();

  return {
    onError: useErrorToast(),
    onSuccess: (_output: unknown, input: Removed) => {
      const ids = idsOf(input);

      const readsRemoved = (query: Query) => {
        const key = OneRecord.safeParse(query.queryKey);

        return key.success && ids.includes(key.data[1].input.id);
      };

      for (const contentId of ids) dismiss({ contentType, contentId });

      return queryClient.invalidateQueries({
        queryKey,
        predicate: (query) => !readsRemoved(query),
      });
    },
  };
};
