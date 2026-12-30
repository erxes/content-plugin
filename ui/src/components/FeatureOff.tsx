import type { Icon } from '@tabler/icons-react';
import { Link } from 'react-router-dom';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { type SectionId, settingsPath } from '@/settings/sections.ts';
import { EmptyState } from './States.tsx';

/**
 * A page of a feature the website has off, with the way to turn it on. The sidebar hides the page
 * then, so this is for an old link.
 */
export const FeatureOff = ({
  websiteId,
  section,
  icon,
  title,
  link,
}: {
  websiteId: string;
  /** The settings page with the feature's switch. */
  section: SectionId;
  icon: Icon;
  /** English source text, as `link`. */
  title: string;
  link: string;
}) => {
  const t = useT();
  const { can } = useAccess();

  return (
    <EmptyState
      icon={icon}
      title={t(title)}
      description={
        can('website.manage') && (
          <Link className="underline" to={settingsPath(websiteId, section)}>
            {t(link)}
          </Link>
        )
      }
    />
  );
};
