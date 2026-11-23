import {
  IconCode,
  IconLanguage,
  IconLock,
  IconLogin2,
  IconNews,
  IconPalette,
  IconSearch,
  IconWorld,
  type Icon,
} from '@tabler/icons-react';

export interface SettingsNavItem {
  /** English source text: the sidebar's entry and the page's last crumb. */
  name: string;
  /** Under `cms/:websiteId/settings/`. */
  path: string;
  icon: Icon;
}

/**
 * A website's settings, each its own page in the settings sidebar, named and drawn as the
 * other plugins' settings are: eCommerce's details and Website API, Frontline's permissions.
 * All need `website.manage`.
 */
export const SETTINGS_NAV: SettingsNavItem[] = [
  { name: 'Website details', path: 'details', icon: IconWorld },
  { name: 'Appearance', path: 'appearance', icon: IconPalette },
  { name: 'Search engines', path: 'search', icon: IconSearch },
  { name: 'Posts', path: 'posts', icon: IconNews },
  { name: 'Languages', path: 'languages', icon: IconLanguage },
  { name: 'Permissions', path: 'permissions', icon: IconLock },
  { name: 'Customer sign-in', path: 'sign-in', icon: IconLogin2 },
  { name: 'Website API', path: 'api', icon: IconCode },
];

/** The settings page a name of `SETTINGS_NAV` opens. */
export const settingsPath = (path: string) => `settings/${path}`;
