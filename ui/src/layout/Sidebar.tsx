import {
  IconCategory,
  IconFileText,
  IconForms,
  IconLayoutList,
  IconMenu2,
  IconNews,
  IconSettings,
  IconTags,
  IconWorld,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { NavigationMenuLinkItem, Sidebar } from 'erxes-ui';
import { useMatch } from 'react-router-dom';
import { useAccess } from '../lib/access.tsx';
import { useT } from '../lib/i18n.ts';
import { orpc } from '../orpc.ts';

/** A website's sections, under `/content/cms/:websiteId/`; each route checks the same permission. */
export const WEBSITE_NAV = [
  { name: 'Posts', path: 'posts', action: 'post.view', icon: IconNews },
  { name: 'Pages', path: 'pages', action: 'post.view', icon: IconFileText },
  { name: 'Categories', path: 'categories', action: 'post.view', icon: IconCategory },
  { name: 'Tags', path: 'tags', action: 'post.view', icon: IconTags },
  { name: 'Menus', path: 'menus', action: 'post.view', icon: IconMenu2 },
  { name: 'Post types', path: 'custom-types', action: 'website.manage', icon: IconLayoutList },
  { name: 'Custom fields', path: 'custom-fields', action: 'website.manage', icon: IconForms },
  { name: 'Settings', path: 'settings', action: 'website.manage', icon: IconSettings },
];

/** The website open in the address, if any. */
export const useOpenWebsiteId = () => useMatch('/content/cms/:websiteId/*')?.params.websiteId;

const WebsitePicker = ({ current }: { current?: string }) => {
  const t = useT();
  const { data: websites = [] } = useQuery(orpc.websites.list.queryOptions({ input: {} }));

  return (
    <Sidebar.Group>
      <Sidebar.GroupLabel>{t('Websites')}</Sidebar.GroupLabel>
      <Sidebar.GroupContent>
        <Sidebar.Menu>
          <NavigationMenuLinkItem
            name={t('All websites')}
            path="cms"
            pathPrefix="content"
            icon={IconWorld}
            isActive={!current}
          />
          {websites
            .filter((website) => website.canOpen)
            .map((website) => (
              <NavigationMenuLinkItem
                key={website.id}
                name={website.name}
                path={`cms/${website.id}/posts`}
                pathPrefix="content"
                isActive={website.id === current}
              />
            ))}
        </Sidebar.Menu>
      </Sidebar.GroupContent>
    </Sidebar.Group>
  );
};

export const ContentSidebar = () => {
  const t = useT();
  const { can } = useAccess();
  const websiteId = useOpenWebsiteId();

  return (
    <>
      {websiteId && (
        <Sidebar.Group>
          <Sidebar.GroupContent>
            <Sidebar.Menu>
              {WEBSITE_NAV.filter((item) => can(item.action)).map(
                ({ action: _action, ...item }) => (
                  <NavigationMenuLinkItem
                    key={item.path}
                    {...item}
                    path={`cms/${websiteId}/${item.path}`}
                    name={t(item.name)}
                    pathPrefix="content"
                  />
                ),
              )}
            </Sidebar.Menu>
          </Sidebar.GroupContent>
        </Sidebar.Group>
      )}
      <WebsitePicker current={websiteId} />
    </>
  );
};
