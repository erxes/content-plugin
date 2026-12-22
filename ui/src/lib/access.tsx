import { IconAlertCircle, IconLock } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Button, Spinner } from 'erxes-ui';
import type { ReactNode } from 'react';
import { EmptyState } from '~/components/States.tsx';
import { orpc } from '~/orpc.ts';
import { useT } from '~/i18n/i18n.ts';

/** An action as the API names it, without the `content.` prefix: `post.view`. */
export type Action = string;

/**
 * A role can change in another session. Recheck when the member returns to this tab.
 */
export const useAccess = () => {
  const { data, isPending, isError, isFetching, refetch } = useQuery({
    ...orpc.me.queryOptions(),
    refetchOnWindowFocus: true,
  });

  const granted = new Set(data?.permissions ?? []);
  const can = (action: Action) => action === 'none' || granted.has(`content.${action}`);

  return {
    loading: isPending,
    failed: isError,
    checking: isFetching,
    refetch,
    userId: data?.userId,
    readOnly: data?.readOnly ?? false,
    /** An owner sees every post, a draft held for one editor's review too, and may take it back. */
    isOwner: data?.role === 'owner',
    can,
    /** Whether the member may write in this language. */
    writesIn: (language: string) => can('language.all') || can(`language.${language}`),
  };
};

export const AccessGuard = ({ action, children }: { action: Action; children: ReactNode }) => {
  const t = useT();
  const { can, loading, failed, checking, refetch } = useAccess();

  if (can(action)) return children;

  if (loading) return <Spinner />;

  return (
    <EmptyState
      className="h-full"
      icon={failed ? IconAlertCircle : IconLock}
      title={failed ? t('Could not check your access') : t('You do not have access to this page')}
      description={
        <span className="flex flex-col items-center gap-3">
          {!failed && t('Ask an administrator to give you a role.')}
          <Button variant="outline" disabled={checking} onClick={() => void refetch()}>
            {t('Check access again')}
          </Button>
        </span>
      }
    />
  );
};
