import { useMutation } from '@tanstack/react-query';
import { useToast } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import { useErrorToast } from '~/lib/errors.ts';
import type { Outputs } from '~/lib/types.ts';
import { orpc } from '~/orpc.ts';

/** Many library files as one ZIP, which the browser downloads by itself. */
export const useDownload = () => {
  const t = useT();
  const { toast } = useToast();

  const options = {
    onError: useErrorToast(),
    onSuccess: ({ url, files }: Outputs['files']['downloadAll']) => {
      // The API answers it as an attachment, so the page stays.
      window.location.assign(url);
      toast({ title: t('Downloading {{total}} files as a ZIP', { total: files }) });
    },
  };

  return {
    selected: useMutation(orpc.files.downloadSelected.mutationOptions(options)),
    all: useMutation(orpc.files.downloadAll.mutationOptions(options)),
  };
};
