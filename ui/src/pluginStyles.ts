import { addPluginStyles } from 'erxes-ui';
import { registerTranslations } from './i18n/i18n.ts';
import { PLUGIN } from './orpc.ts';
import css from './styles.css?inline';

let added = false;

/** The plugin's Tailwind utilities and text, for its pages and the section it adds to core's panel. */
export const addContentStyles = () => {
  if (added) return;

  added = true;
  registerTranslations();
  addPluginStyles(PLUGIN, css);
};
