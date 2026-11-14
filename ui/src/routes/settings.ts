import { page, type PageRoute } from './route.ts';

const websites = () => import('../pages/websites/WebsitesPage.tsx');

/** The website's settings: general, languages, access and its API key. */
export const SETTINGS_ROUTES: PageRoute[] = [];

/** The websites index under `/content/cms`. */
export const WEBSITES_ROUTE: PageRoute = {
  path: 'cms',
  Component: page(websites, 'WebsitesPage'),
  action: 'post.view',
};
