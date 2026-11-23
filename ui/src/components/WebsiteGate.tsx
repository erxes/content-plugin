import { IconLock, IconWorld } from '@tabler/icons-react';
import { Spinner } from 'erxes-ui';
import { useAtom, useAtomValue } from 'jotai';
import { type ReactNode, useEffect } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useT } from '~/i18n/i18n.ts';
import { lastWebsiteState, useWebsiteId, useWebsites, websitePath } from '~/lib/website.ts';
import { EmptyState } from './States.tsx';

const Loading = () => (
  <div className="flex h-full items-center justify-center">
    <Spinner />
  </div>
);

const AllWebsitesLink = () => {
  const t = useT();

  return (
    <Link to="/content/cms" className="font-medium text-primary-text underline">
      {t('See all websites')}
    </Link>
  );
};

/**
 * Opens the website the address names once it is known to exist and this member may open it,
 * and remembers it for links that name no website. A deleted one, or one open only to its
 * assigned members, says so, with the way to the others.
 */
export const WebsiteGate = ({ children }: { children: ReactNode }) => {
  const t = useT();
  const websiteId = useWebsiteId();
  const { websites, loading } = useWebsites();
  const website = websites.find((item) => item.id === websiteId);
  const opens = website?.canOpen === true;
  const [last, setLast] = useAtom(lastWebsiteState);

  // Remembered once it opens; forgotten once it is gone or closed to this member.
  useEffect(() => {
    if (loading) return;

    if (opens && last !== websiteId) setLast(websiteId);
    else if (!opens && last === websiteId) setLast(null);
  }, [loading, opens, websiteId, last, setLast]);

  if (loading) return <Loading />;

  if (!website) {
    return (
      <EmptyState
        className="h-full"
        icon={IconWorld}
        title={t('This website does not exist')}
        description={
          <>
            {t('It may have been deleted.')} <AllWebsitesLink />
          </>
        }
      />
    );
  }

  if (!opens) {
    return (
      <EmptyState
        className="h-full"
        icon={IconLock}
        title={t('Only assigned members can open this website')}
        description={<AllWebsitesLink />}
      />
    );
  }

  return children;
};

/**
 * A link that names no website (`/content`, an old bookmark) opens in the website this browser
 * used last, keeping the rest of the address; the websites list when there is none to open.
 */
export const InLastWebsite = () => {
  const { pathname, search } = useLocation();
  const { websites, loading } = useWebsites();
  const rest = pathname.replace(/^\/content\/?/u, '');
  const last = useAtomValue(lastWebsiteState);

  if (loading) return <Loading />;

  if (!last || !websites.some((website) => website.id === last && website.canOpen)) {
    return <Navigate to="/content/cms" replace />;
  }

  return <Navigate to={`${websitePath(last, rest || 'posts')}${search}`} replace />;
};
