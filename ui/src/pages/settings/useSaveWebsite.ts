import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from 'erxes-ui';
import { useErrorToast } from '../../lib/errors.ts';
import { useT } from '../../lib/i18n.ts';
import { orpc } from '../../orpc.ts';

/** Saves part of a website's settings and refreshes everything that shows it. */
export const useSaveWebsite = () => {
  const t = useT();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation(
    orpc.websites.update.mutationOptions({
      onError: useErrorToast(),
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: orpc.websites.key() });
        toast({ title: t('Saved') });
      },
    }),
  );
};
