import { IconAd2 } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '~/components/States.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import type { Website } from '~/lib/types.ts';
import { settingsPath } from '@/settings/sections.ts';

/**
 * A banner page's content while the website has banners on; otherwise what turns them on. The
 * sidebar hides the pages then, so this is for an old link.
 */
export const BannersOff = ({
  website,
  children,
}: {
  website: Website | undefined;
  children: ReactNode;
}) => {
  const t = useT();
  const { can } = useAccess();

  if (!website || website.bannersEnabled) return children;

  return (
    <EmptyState
      icon={IconAd2}
      title={t('Banners are off for this website')}
      description={
        can('website.manage') && (
          <Link className="underline" to={settingsPath(website.id, 'banners')}>
            {t('Turn them on in the website settings')}
          </Link>
        )
      }
    />
  );
};
