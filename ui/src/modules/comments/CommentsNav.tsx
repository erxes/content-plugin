import { IconMessage } from '@tabler/icons-react';
import { NavigationMenuLinkItem } from 'erxes-ui';
import { NavCount } from '~/components/NavSection.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useWaitingComments } from './useComments.ts';

/** Comments in the sidebar, with how many wait for a moderator. */
export const CommentsNav = ({ websiteId }: { websiteId: string }) => {
  const t = useT();
  const waiting = useWaitingComments(websiteId);

  return (
    <NavigationMenuLinkItem
      to={`/content/cms/${websiteId}/comments`}
      icon={IconMessage}
      name={t('Comments')}
      action={<NavCount count={waiting} />}
    />
  );
};
