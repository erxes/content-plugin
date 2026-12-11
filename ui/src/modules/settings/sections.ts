import {
  IconAd2,
  IconAppWindow,
  IconLanguage,
  IconLock,
  IconNews,
  IconPalette,
  IconSearch,
  IconWorld,
  type Icon,
} from '@tabler/icons-react';

/** The settings sidebar's groups of pages, in order. The English name is the translation key. */
const SETTINGS_GROUPS = ['General', 'Content', 'Access and connections'] as const;

interface SettingsSection {
  /** The page's address under `cms/:websiteId/settings/`. */
  id: string;
  group: (typeof SETTINGS_GROUPS)[number];
  /** English source text: the sidebar's entry and the page's last crumb. */
  name: string;
  icon: Icon;
  /** `form`: one form saved by the page's Save bar. `instant`: each change saves at once. */
  saves: 'form' | 'instant';
}

/**
 * A website's settings pages in the sidebar's order, group by group, as every plugin's settings
 * are laid out. All need `website.manage`. The Website API page is always last.
 */
const SETTINGS_SECTIONS = [
  { id: 'details', group: 'General', name: 'Website details', icon: IconAppWindow, saves: 'form' },
  { id: 'appearance', group: 'General', name: 'Appearance', icon: IconPalette, saves: 'form' },
  { id: 'languages', group: 'General', name: 'Languages', icon: IconLanguage, saves: 'form' },
  { id: 'posts', group: 'Content', name: 'Posts', icon: IconNews, saves: 'form' },
  { id: 'search', group: 'Content', name: 'Search engines', icon: IconSearch, saves: 'form' },
  { id: 'banners', group: 'Content', name: 'Banners', icon: IconAd2, saves: 'instant' },
  {
    id: 'permissions',
    group: 'Access and connections',
    name: 'Permissions',
    icon: IconLock,
    saves: 'form',
  },
  {
    id: 'api',
    group: 'Access and connections',
    name: 'Website API',
    icon: IconWorld,
    saves: 'instant',
  },
] as const satisfies SettingsSection[];

export type SectionId = (typeof SETTINGS_SECTIONS)[number]['id'];

/** Each group with its pages, in the sidebar's order. */
export const settingsByGroup = () =>
  SETTINGS_GROUPS.map((group) => ({
    group,
    sections: SETTINGS_SECTIONS.filter((section) => section.group === group),
  }));

/** `/content/cms/<website>/settings`, or one of its pages. */
export const settingsPath = (websiteId: string, id?: SectionId) =>
  `/content/cms/${websiteId}/settings${id ? `/${id}` : ''}`;
