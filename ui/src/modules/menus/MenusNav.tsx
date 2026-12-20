import { IconList, IconMenu2, IconPlus } from '@tabler/icons-react';
import { Sidebar, useOpenRecord } from 'erxes-ui';
import { useLocation } from 'react-router-dom';
import { NavSection, NavSubLink, useOnPath } from '~/components/NavSection.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { MENU_LIST_TYPE } from '~/lib/records.ts';
import { websitePath } from '~/lib/website.ts';
import { useMenuLists } from './MenuListPanel.tsx';

/** Under Menus, after the website's menus: a new one opens in core's side panel. */
const NewMenuLink = ({ websiteId }: { websiteId: string }) => {
  const t = useT();
  const { openNew } = useOpenRecord();

  return (
    <Sidebar.SubItem>
      <Sidebar.SubButton
        render={
          <button
            type="button"
            aria-label={t('New menu')}
            onClick={() => openNew(MENU_LIST_TYPE, { websiteId })}
          />
        }
      >
        <IconPlus />
        <span className="min-w-0 flex-1 truncate text-left">{t('New menu')}</span>
      </Sidebar.SubButton>
    </Sidebar.SubItem>
  );
};

/**
 * Menus in the sidebar, each of the website's menus under it (Main, Footer…), then New menu.
 * Menus itself lists every menu's entries.
 */
export const MenusNav = ({ websiteId }: { websiteId: string }) => {
  const t = useT();
  const { can } = useAccess();
  const base = websitePath(websiteId, 'menus');
  const menus = useMenuLists(websiteId).data ?? [];

  return (
    <NavSection
      to={base}
      icon={IconMenu2}
      name={t('Menus')}
      isActive={useLocation().pathname === base}
      inSection={useOnPath(base)}
    >
      {menus.map((menu) => (
        <NavSubLink key={menu.id} to={`${base}/${menu.id}`} icon={IconList} name={menu.name} />
      ))}
      {can('website.manage') && <NewMenuLink websiteId={websiteId} />}
    </NavSection>
  );
};
