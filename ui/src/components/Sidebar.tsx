import {
  IconAd2,
  IconChartBar,
  IconChevronLeft,
  IconFileText,
  IconHistory,
  IconLayoutGrid,
  IconMenu2,
  IconMessage,
  IconNews,
  IconNotes,
  IconPhoto,
  IconSettings,
  IconWorld,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { AppLayoutFooterLink, NavigationMenuLinkItem, Sidebar } from 'erxes-ui';
import { useEffect, useRef } from 'react';
import { Link, useLocation, useMatch } from 'react-router-dom';
import { useAccess } from '~/lib/access.tsx';
import { useT } from '~/i18n/i18n.ts';
import { isNewsroom, useMediaOn, useWebsiteQuery, useWebsites } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { WebsiteSwitcher, WebsiteSwitcherItem } from './WebsiteSwitcher.tsx';
import { CommentsNav } from '@/comments/CommentsNav.tsx';
import { MediaNav } from '@/media/MediaNav.tsx';
import { MenusNav } from '@/menus/MenusNav.tsx';
import { PostsNav } from '@/posts/PostLists.tsx';
import { ReportsNav } from '@/reports/ReportsNav.tsx';
import { settingsByGroup, settingsPath } from '@/settings/sections.ts';
import { TrashNav } from '@/trash/TrashLists.tsx';

/**
 * A website's content, under `/content/cms/:websiteId/`; each route checks the same permission.
 * For review, Categories and Tags sit under Posts (`PostsNav`). Its settings, Post types and
 * Custom fields among them, are apart, behind the link at the sidebar's foot
 * (`WebsiteSettingsLink`).
 */
const WEBSITE_NAV = [
  { name: 'Posts', path: 'posts', action: 'post.view', icon: IconNews },
  { name: 'Pages', path: 'pages', action: 'post.view', icon: IconFileText },
  // Only while the website has its library on (settings › Media).
  { name: 'Media', path: 'media', action: 'post.view', icon: IconPhoto },
  { name: 'Menus', path: 'menus', action: 'post.view', icon: IconMenu2 },
  // Only while the website takes comments (settings › Posts).
  { name: 'Comments', path: 'comments', action: 'comment.moderate', icon: IconMessage },
  // Only while the website has banners on (settings › Banners).
  { name: 'Banners', path: 'banners', action: 'banner.manage', icon: IconAd2 },
  { name: 'Reports', path: 'reports', action: 'post.view', icon: IconChartBar },
  { name: 'Activity log', path: 'activity', action: 'activity.view', icon: IconHistory },
];

type NavItem = (typeof WEBSITE_NAV)[number];

/**
 * The website's sections, each active post type's own list right after Posts. A type shows as
 * soon as it is made, and leaves when it is turned off or deleted.
 */
const useWebsiteNav = (websiteId: string): NavItem[] => {
  const types = useQuery(orpc.postTypes.list.queryOptions({ input: { websiteId } })).data ?? [];

  const website = useWebsiteQuery(websiteId);
  const mediaOn = useMediaOn(websiteId);
  const bannersOn = website?.bannersEnabled === true && isNewsroom(website);

  const typeItems = types
    .filter((type) => type.isActive)
    .map((type) => ({
      name: type.pluralLabel || type.label,
      path: `types/${type.code}`,
      action: 'post.view',
      icon: IconNotes,
    }));

  return WEBSITE_NAV.flatMap((item) => {
    if (item.path === 'posts') return [item, ...typeItems];

    if (item.path === 'banners' && !bannersOn) return [];

    if (item.path === 'media' && !mediaOn) return [];

    if (item.path === 'comments' && !website?.allowComments) return [];

    return [item];
  });
};

/**
 * The website open in the address, once it is known to exist and this member may open it; the
 * sidebar shows no pages of a deleted or closed one, whose page says so.
 */
const useOpenWebsiteId = () => {
  const websiteId = useMatch('/content/cms/:websiteId/*')?.params.websiteId;
  const { websites } = useWebsites();

  return websites.some((website) => website.id === websiteId && website.canOpen)
    ? websiteId
    : undefined;
};

/** The websites the member may open, on the websites list. */
const WebsitePicker = () => {
  const t = useT();
  const { websites } = useWebsites();

  return (
    <Sidebar.Group>
      <Sidebar.GroupLabel>{t('Websites')}</Sidebar.GroupLabel>
      <Sidebar.GroupContent>
        <Sidebar.Menu>
          <NavigationMenuLinkItem
            name={t('All websites')}
            to="/content/cms"
            icon={IconLayoutGrid}
          />
          {websites
            .filter((website) => website.canOpen)
            .map((website) => (
              <NavigationMenuLinkItem
                key={website.id}
                name={website.name}
                to={`/content/cms/${website.id}/posts`}
                icon={IconWorld}
              />
            ))}
        </Sidebar.Menu>
      </Sidebar.GroupContent>
    </Sidebar.Group>
  );
};

/** The open website's sections. */
const WebsiteNav = ({ websiteId }: { websiteId: string }) => {
  const t = useT();
  const { can, userId } = useAccess();

  const newsroom = isNewsroom(useWebsiteQuery(websiteId));

  const items = useWebsiteNav(websiteId).flatMap((item) => {
    // Everyone's reports for those given them; on a news website, a writer's own for the others.
    if (item.path !== 'reports' || can('reports.view')) return [item];

    return userId && newsroom
      ? [{ ...item, name: 'My report', path: `reports/writers/${userId}` }]
      : [];
  });

  return (
    <Sidebar.Group>
      <Sidebar.GroupContent>
        <Sidebar.Menu>
          {items
            .filter((item) => can(item.action))
            .map(({ path, name, icon }) =>
              path === 'posts' ? (
                <PostsNav key={path} websiteId={websiteId} />
              ) : path === 'menus' ? (
                <MenusNav key={path} websiteId={websiteId} />
              ) : path === 'media' ? (
                <MediaNav key={path} websiteId={websiteId} />
              ) : path === 'comments' ? (
                <CommentsNav key={path} websiteId={websiteId} />
              ) : path === 'reports' ? (
                <ReportsNav key={path} websiteId={websiteId} />
              ) : (
                <NavigationMenuLinkItem
                  key={path}
                  to={`/content/cms/${websiteId}/${path}`}
                  icon={icon}
                  name={t(name)}
                />
              ),
            )}
        </Sidebar.Menu>
        {/* The Trash apart at the bottom: what was taken off the site, not part of it. */}
        {can('post.delete') && (
          <>
            <Sidebar.Separator />
            <Sidebar.Menu>
              <TrashNav websiteId={websiteId} />
            </Sidebar.Menu>
          </>
        )}
      </Sidebar.GroupContent>
    </Sidebar.Group>
  );
};

/**
 * At the sidebar's foot, as eCommerce's store settings: the open website's settings, for a member
 * who may open one of their pages.
 */
export const WebsiteSettingsLink = () => {
  const t = useT();
  const { can } = useAccess();
  const websiteId = useOpenWebsiteId();

  if (!websiteId || !settingsByGroup(can).length) return null;

  return (
    <AppLayoutFooterLink
      to={`/content/cms/${websiteId}/settings`}
      name={t('Website settings')}
      icon={IconSettings}
    />
  );
};

/**
 * The settings' own sidebar, as core's Settings and every plugin's: the way back pinned on top,
 * the website switcher, then each group's pages.
 */
export const SettingsSidebar = () => {
  const t = useT();
  const { can } = useAccess();
  const websiteId = useOpenWebsiteId();
  const newsroom = isNewsroom(useWebsiteQuery(websiteId ?? ''));
  useCloseOnNavigate();

  if (!websiteId) return <WebsitePicker />;

  return (
    <>
      <Sidebar.Header variant="sticky">
        <Sidebar.Menu>
          <Sidebar.MenuItem>
            <Sidebar.MenuButton render={<Link to={`/content/cms/${websiteId}/posts`} />}>
              <IconChevronLeft />
              <span className="min-w-0 flex-1 truncate">{t('Back to the website')}</span>
            </Sidebar.MenuButton>
          </Sidebar.MenuItem>
        </Sidebar.Menu>
      </Sidebar.Header>
      <Sidebar.Group variant="compact">
        <Sidebar.Menu>
          <WebsiteSwitcherItem websiteId={websiteId} />
        </Sidebar.Menu>
      </Sidebar.Group>
      {settingsByGroup(can, newsroom).map(({ group, sections }) => (
        <Sidebar.Group key={group} variant="compact">
          <Sidebar.GroupLabel>{t(group)}</Sidebar.GroupLabel>
          <Sidebar.GroupContent>
            <Sidebar.Menu>
              {sections.map(({ id, name, icon }) => (
                <NavigationMenuLinkItem
                  key={id}
                  to={settingsPath(websiteId, id)}
                  icon={icon}
                  name={t(name)}
                  // Its own label: the default one capitalizes every word.
                  label={<span className="min-w-0 flex-1 truncate">{t(name)}</span>}
                />
              ))}
            </Sidebar.Menu>
          </Sidebar.GroupContent>
        </Sidebar.Group>
      ))}
    </>
  );
};

/**
 * On a phone the sidebar is a sheet over the page; it closes once a link opens another page, so
 * the page shows without a second tap.
 */
const useCloseOnNavigate = () => {
  const { pathname } = useLocation();
  const { isMobile, setOpenMobile } = Sidebar.useSidebar();
  // The page the sheet opened on: it stays open until the address moves off it.
  const shownOn = useRef(pathname);

  useEffect(() => {
    if (shownOn.current === pathname) return;
    shownOn.current = pathname;

    if (isMobile) setOpenMobile(false);
  }, [pathname, isMobile, setOpenMobile]);
};

/**
 * The content sidebar: in a website, the switcher and the website's pages; on the websites list,
 * the websites, as eCommerce's stores page lists its stores.
 */
export const ContentSidebar = () => {
  const websiteId = useOpenWebsiteId();
  useCloseOnNavigate();

  return websiteId ? (
    <>
      <WebsiteSwitcher websiteId={websiteId} />
      <WebsiteNav websiteId={websiteId} />
    </>
  ) : (
    <WebsitePicker />
  );
};
