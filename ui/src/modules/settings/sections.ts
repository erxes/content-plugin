import {
  IconAd2,
  IconAppWindow,
  IconForms,
  IconLanguage,
  IconLayoutList,
  IconNews,
  IconPalette,
  IconRoute,
  IconSearch,
  IconShieldLock,
  IconUsers,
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
  /** The action the page needs, when not `website.manage`. */
  action?: 'team.manage';
  /** Only a news website has the page. */
  newsroom?: true;
}

/**
 * A website's settings pages in the sidebar's order, group by group, as every plugin's settings
 * are laid out. Each needs `website.manage`, but Members and Roles, which need `team.manage`.
 * The Website API page is always last.
 */
const SETTINGS_SECTIONS = [
  { id: 'details', group: 'General', name: 'Website details', icon: IconAppWindow, saves: 'form' },
  { id: 'appearance', group: 'General', name: 'Appearance', icon: IconPalette, saves: 'form' },
  { id: 'languages', group: 'General', name: 'Languages', icon: IconLanguage, saves: 'form' },
  { id: 'posts', group: 'Content', name: 'Posts', icon: IconNews, saves: 'form' },
  // Lists of the website's structure: each entry opens in the side panel and saves there.
  {
    id: 'post-types',
    group: 'Content',
    name: 'Post types',
    icon: IconLayoutList,
    saves: 'instant',
  },
  {
    id: 'custom-fields',
    group: 'Content',
    name: 'Custom fields',
    icon: IconForms,
    saves: 'instant',
  },
  { id: 'search', group: 'Content', name: 'Search engines', icon: IconSearch, saves: 'form' },
  { id: 'redirects', group: 'Content', name: 'Redirects', icon: IconRoute, saves: 'instant' },
  {
    id: 'banners',
    group: 'Content',
    name: 'Banners',
    icon: IconAd2,
    saves: 'instant',
    newsroom: true,
  },
  {
    id: 'members',
    group: 'Access and connections',
    name: 'Members',
    icon: IconUsers,
    saves: 'form',
    action: 'team.manage',
  },
  {
    id: 'roles',
    group: 'Access and connections',
    name: 'Roles',
    icon: IconShieldLock,
    saves: 'instant',
    action: 'team.manage',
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

/** The action a settings page needs. */
export const actionOf = (section: SettingsSection) => section.action ?? 'website.manage';

/**
 * Each group with the pages `can` opens, in the sidebar's order, a news website's own only when
 * `newsroom`; every page without `can`.
 */
export const settingsByGroup = (can: (action: string) => boolean = () => true, newsroom = true) =>
  SETTINGS_GROUPS.map((group) => ({
    group,
    sections: SETTINGS_SECTIONS.filter(
      (section: SettingsSection) =>
        section.group === group && can(actionOf(section)) && (newsroom || !section.newsroom),
    ),
  })).filter(({ sections }) => sections.length > 0);

/** `/content/cms/<website>/settings`, or one of its pages. */
export const settingsPath = (websiteId: string, id?: SectionId) =>
  `/content/cms/${websiteId}/settings${id ? `/${id}` : ''}`;
