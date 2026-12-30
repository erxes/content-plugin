import { IconAd2 } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { FeatureOff } from '~/components/FeatureOff.tsx';
import type { Website } from '~/lib/types.ts';

/** A banner page's content while the website has banners on; otherwise what turns them on. */
export const BannersOff = ({
  website,
  children,
}: {
  website: Website | undefined;
  children: ReactNode;
}) =>
  !website || website.bannersEnabled ? (
    children
  ) : (
    <FeatureOff
      websiteId={website.id}
      section="banners"
      icon={IconAd2}
      title="Banners are off for this website"
      link="Turn them on in the website settings"
    />
  );
