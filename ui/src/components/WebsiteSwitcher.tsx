import { IconCheck, IconLayoutGrid, IconLock, IconSelector, IconWorld } from '@tabler/icons-react';
import { DropdownMenu, Sidebar } from 'erxes-ui';
import { useLocation, useNavigate } from 'react-router-dom';
import { useT } from '~/i18n/i18n.ts';
import { sectionOf, useWebsites, websitePath } from '~/lib/website.ts';

/**
 * The open website, a menu of the others, and the way back to all of them. Switching opens the
 * same page of the other website. A website open only to its assigned members shows locked to
 * everyone else.
 */
export const WebsiteSwitcherItem = ({ websiteId }: { websiteId: string }) => {
  const t = useT();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { websites } = useWebsites();
  const name = websites.find((website) => website.id === websiteId)?.name;
  const section = sectionOf(pathname);

  return (
    <Sidebar.MenuItem>
      <DropdownMenu>
        <DropdownMenu.Trigger render={<Sidebar.MenuButton />}>
          <IconWorld />
          <span className="min-w-0 flex-1 truncate">{name ?? t('Website')}</span>
          {/* After the visible name, so the button's name starts with it. */}
          <span className="sr-only">{t('Switch website')}</span>
          <IconSelector className="text-muted-foreground" />
        </DropdownMenu.Trigger>
        <DropdownMenu.Content align="start" className="min-w-56">
          <DropdownMenu.Label>{t('Websites')}</DropdownMenu.Label>
          {websites.map((website) => (
            <DropdownMenu.Item
              key={website.id}
              disabled={!website.canOpen}
              onClick={() => void navigate(websitePath(website.id, section))}
            >
              {website.canOpen ? <IconWorld /> : <IconLock aria-label={t('Locked')} />}
              <span className="min-w-0 flex-1 truncate">{website.name}</span>
              {website.id === websiteId && <IconCheck className="text-primary" />}
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Separator />
          <DropdownMenu.Item onClick={() => void navigate('/content/cms')}>
            <IconLayoutGrid />
            {t('All websites')}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu>
    </Sidebar.MenuItem>
  );
};

/** The content sidebar's first row, as eCommerce's store switcher. */
export const WebsiteSwitcher = ({ websiteId }: { websiteId: string }) => (
  <Sidebar.Header>
    <Sidebar.Menu>
      <WebsiteSwitcherItem websiteId={websiteId} />
    </Sidebar.Menu>
  </Sidebar.Header>
);
