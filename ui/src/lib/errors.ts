import { useToast } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Try again.';

/** Shows a failed mutation as a toast: `useMutation(... { onError: useErrorToast() })`. */
export const useErrorToast = () => {
  const t = useT();
  const { toast } = useToast();

  return (error: unknown) => {
    toast({ title: t(errorMessage(error)), variant: 'destructive' });
  };
};
