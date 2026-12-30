import { Navigate } from 'react-router-dom';
import { useAccess } from '~/lib/access.tsx';
import { useWebsiteId, websitePath } from '~/lib/website.ts';
import { type SectionId, settingsPath } from '@/settings/sections.ts';

/** A settings page that once had its own address among the website's pages. */
export const MovedToSettings = ({ id }: { id: SectionId }) => (
  <Navigate to={settingsPath(useWebsiteId(), id)} replace />
);

export const PostTypesMoved = () => <MovedToSettings id="post-types" />;

/** The overview, folded into the reports: everyone's for those who see them, else their own. */
export const OverviewMoved = () => {
  const websiteId = useWebsiteId();
  const { can, userId } = useAccess();

  const to = can('reports.view') ? 'reports' : userId ? `reports/writers/${userId}` : 'posts';

  return <Navigate to={websitePath(websiteId, to)} replace />;
};

export const FieldGroupsMoved = () => <MovedToSettings id="custom-fields" />;
