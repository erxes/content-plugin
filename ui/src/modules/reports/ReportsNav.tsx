import { IconChartBar, IconHeartbeat, IconHistory, IconNews, IconUsers } from '@tabler/icons-react';
import { useLocation } from 'react-router-dom';
import { NavSection, NavSubLink } from '~/components/NavSection.tsx';
import { useT } from '~/i18n/i18n.ts';
import { isNewsroom, useWebsiteQuery } from '~/lib/website.ts';
import { periodSearch } from './period.ts';

/** The report pages under Reports in the sidebar; Reports itself opens the overview. */
const REPORT_PAGES = [
  { path: 'reports/posts', name: 'Posts', icon: IconNews },
  { path: 'reports/writers', name: 'Writers', icon: IconUsers },
  { path: 'reports/health', name: 'Content health', icon: IconHeartbeat },
  { path: 'reports/audit', name: 'Audit log', icon: IconHistory },
];

/** Reports in the sidebar for members who see everyone's posts, its pages folding under it. */
export const ReportsNav = ({ websiteId }: { websiteId: string }) => {
  const t = useT();
  const { pathname, search } = useLocation();
  const base = `/content/cms/${websiteId}`;
  const inSection = pathname.split('/')[4] === 'reports';
  // Moving between reports keeps the period picked.
  const period = inSection ? periodSearch(search) : '';
  const newsroom = isNewsroom(useWebsiteQuery(websiteId));

  return (
    <NavSection
      to={`${base}/reports${period}`}
      icon={IconChartBar}
      name={t('Reports')}
      isActive={pathname === `${base}/reports`}
      inSection={inSection}
    >
      {/* A company's website has the overview only. */}
      {(newsroom ? REPORT_PAGES : []).map((page) => (
        <NavSubLink
          key={page.path}
          to={`${base}/${page.path}`}
          search={period}
          icon={page.icon}
          name={t(page.name)}
        />
      ))}
    </NavSection>
  );
};
