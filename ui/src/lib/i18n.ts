import { useCallback } from 'react';
import { getI18n, useTranslation } from 'react-i18next';
import mn from '../locales/mn.json';

export const I18N_NAMESPACE = 'content';

/**
 * Adds this plugin's text to the host's i18n instance. English is the source
 * text, so the English bundle holds only the app name.
 */
export const registerTranslations = () => {
  const i18n = getI18n();

  i18n.addResourceBundle('en', I18N_NAMESPACE, { content: 'Content' }, true, true);
  i18n.addResourceBundle('mn', I18N_NAMESPACE, mn, true, true);
};

/**
 * Translates English source text. Separators are off so sentences with "." or
 * ":" stay whole keys. Do not name a value `count`: i18next would look for
 * plural keys.
 */
export const useT = () => {
  const { t } = useTranslation(I18N_NAMESPACE);

  return useCallback(
    (key: string, values?: Record<string, string | number>): string =>
      t(key, { nsSeparator: false, keySeparator: false, ...values }),
    [t],
  );
};
