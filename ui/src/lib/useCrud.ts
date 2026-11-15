import { useQueryClient } from '@tanstack/react-query';
import { useConfirm } from 'erxes-ui';
import { useErrorToast } from './errors.ts';
import { useT } from '~/i18n/i18n.ts';

/** What every list's mutations share: errors as toasts, a refresh after, and a delete prompt. */
export const useCrud = (queryKey: readonly unknown[]) => {
  const t = useT();
  const queryClient = useQueryClient();
  const { confirm } = useConfirm();

  return {
    onError: useErrorToast(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
    confirmDelete: (name: string, description?: string) =>
      confirm({
        message: t('Delete “{{name}}”?', { name }),
        options: {
          ...(description ? { description: t(description) } : {}),
          okLabel: t('Delete'),
          variants: { ok: 'destructive' },
        },
      }),
  };
};
