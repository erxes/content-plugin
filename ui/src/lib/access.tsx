import { IconLock } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { EmptyState } from '~/components/States.tsx';
import { orpc } from '~/orpc.ts';
import { useT } from '~/i18n/i18n.ts';

/** An action as the API names it, without the `content.` prefix: `post.view`. */
export type Action = string;

/**
 * What the signed-in member may do, from their core roles. The API checks
 * every call again; this only hides what it would refuse.
 */
export const useAccess = () => {
  const { data, isPending } = useQuery(orpc.me.queryOptions());
  const granted = new Set(data?.permissions ?? []);
  const can = (action: Action) => action === 'none' || granted.has(`content.${action}`);

  return {
    loading: isPending,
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
  const { can, loading } = useAccess();

  if (loading || can(action)) return children;

  return (
    <EmptyState
      className="h-full"
      icon={IconLock}
      title={t('You do not have access to this page')}
      description={t('Ask an administrator to give you a role.')}
    />
  );
};
