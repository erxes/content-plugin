import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useConfirm } from 'erxes-ui';
import { useState } from 'react';
import { useErrorToast } from '~/lib/errors.ts';
import type { Outputs } from '~/lib/types.ts';
import { useT } from '~/i18n/i18n.ts';
import { orpc } from '~/orpc.ts';

export type KeyAccess = Outputs['websiteKeys']['replace']['access'];

/** The website's key, and replacing or deleting it after a confirmation. */
export const useApiKey = (websiteId: string) => {
  const t = useT();
  const queryClient = useQueryClient();
  const { confirm } = useConfirm();
  const onError = useErrorToast();
  /** The whole key, shown once after it is made. */
  const [shown, setShown] = useState<string>();
  const current = useQuery(orpc.websiteKeys.get.queryOptions({ input: { websiteId } }));
  const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.websiteKeys.key() });

  const replace = useMutation(
    orpc.websiteKeys.replace.mutationOptions({
      onError,
      onSuccess: async ({ key }) => {
        setShown(key);
        await refresh();
      },
    }),
  );

  const remove = useMutation(
    orpc.websiteKeys.remove.mutationOptions({
      onError,
      onSuccess: async () => {
        setShown(undefined);
        await refresh();
      },
    }),
  );

  const ask = (message: string, okLabel: string) =>
    confirm({
      message,
      options: {
        description: t('Sites using the old key stop working at once.'),
        okLabel,
        variants: { ok: 'destructive' },
      },
    });

  const key = current.data;

  return {
    key,
    shown,
    busy: replace.isPending || remove.isPending,
    replace: (access: KeyAccess) =>
      key
        ? void ask(t('Replace the API key?'), t('Replace')).then(() =>
            replace.mutate({ websiteId, access }),
          )
        : replace.mutate({ websiteId, access }),
    remove: () =>
      void ask(t('Delete the API key?'), t('Delete')).then(() => remove.mutate({ websiteId })),
  };
};
