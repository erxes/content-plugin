import { IconCategory, IconClipboardCheck, IconNews, IconTags } from '@tabler/icons-react';
import { useLocation } from 'react-router-dom';
import { NavCount, NavSection, NavSubLink, useOnPath } from '~/components/NavSection.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { isNewsroom, useWebsiteQuery } from '~/lib/website.ts';
import { useReviewCount } from '@/reviews/useReviews.ts';

/** What sits under Posts in the sidebar: the review queue and the terms posts are filed under. */
const POST_LISTS = [
  // A news website's only: a company's has no review step.
  { path: 'review', name: 'For review', icon: IconClipboardCheck, action: 'post.view' },
  { path: 'categories', name: 'Categories', icon: IconCategory, action: 'post.view' },
  { path: 'tags', name: 'Tags', icon: IconTags, action: 'post.view' },
];

/** The website's pages that count as Posts: its lists, a post, and the lists under it. */
const POST_SECTIONS = new Set(['posts', ...POST_LISTS.map((list) => list.path)]);

/**
 * Posts in the sidebar, with For review (and how many wait), Categories and Tags under it. Folded,
 * Posts carries the review count.
 */
export const PostsNav = ({ websiteId }: { websiteId: string }) => {
  const t = useT();
  const { can } = useAccess();
  const { pathname } = useLocation();
  const base = `/content/cms/${websiteId}`;
  const newsroom = isNewsroom(useWebsiteQuery(websiteId));
  const reviewCount = useReviewCount(websiteId);
  const waiting = newsroom ? reviewCount : 0;

  return (
    <NavSection
      to={`${base}/posts`}
      icon={IconNews}
      name={t('Posts')}
      isActive={useOnPath(`${base}/posts`)}
      inSection={POST_SECTIONS.has(pathname.split('/')[4] ?? '')}
      badge={<NavCount count={waiting} className="right-7" />}
    >
      {POST_LISTS.filter((list) => can(list.action) && (newsroom || list.path !== 'review')).map(
        (list) => (
          <NavSubLink
            key={list.path}
            to={`${base}/${list.path}`}
            icon={list.icon}
            name={t(list.name)}
            count={list.path === 'review' ? waiting : 0}
          />
        ),
      )}
    </NavSection>
  );
};
