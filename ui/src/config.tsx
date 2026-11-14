import { IconWorld } from '@tabler/icons-react';
import type { IUIConfig } from 'erxes-ui';
import { PLUGIN } from './orpc.ts';

/** What web reads from `./config`: the app tab and the page module under `/content/*`. */
export const CONFIG: IUIConfig = {
  name: PLUGIN,
  path: PLUGIN,
  icon: IconWorld,
  modules: [{ name: PLUGIN, path: PLUGIN, icon: IconWorld }],
};
