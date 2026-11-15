import { IconNews, IconWorld } from '@tabler/icons-react';
import type { IUIConfig } from 'erxes-ui';
import { lazy } from 'react';
import { PLUGIN } from './orpc.ts';

// Loaded when web opens a customer, not with the config.
const CustomerPosts = lazy(async () => ({
  default: (await import('@/customers/CustomerPosts.tsx')).CustomerPosts,
}));

/**
 * What web reads from `./config`: the app tab, the page module under
 * `/content/*`, and the Posts section on core's customer panel.
 */
export const CONFIG: IUIConfig = {
  name: PLUGIN,
  path: PLUGIN,
  icon: IconWorld,
  modules: [{ name: PLUGIN, path: PLUGIN, icon: IconWorld }],
  recordSections: [
    { contentType: 'core:customer', title: 'Posts', icon: IconNews, component: CustomerPosts },
  ],
};
