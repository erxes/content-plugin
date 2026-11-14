import { page, type PageRoute } from './route.ts';

const websites = () => import('../pages/websites/WebsitesPage.tsx');
const settings = () => import('../pages/settings/SettingsPage.tsx');

/** The website's settings: general, languages, access and its API key. */
export const SETTINGS_ROUTES: PageRoute[] = [
  { path: 'settings', Component: page(settings, 'SettingsPage'), action: 'website.manage' },
];

/** The websites index under `/content/cms`. */
export const WEBSITES_ROUTE: PageRoute = {
  path: 'cms',
  Component: page(websites, 'WebsitesPage'),
  action: 'post.view',
};
