import { useFormat } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';

/**
 * How a figure moved since as long a range just before it: the change, that the range before
 * had none (no change can be worked out from nothing), or why there is nothing to compare.
 */
export const useChange = () => {
  const t = useT();
  const format = useFormat();

  return (
    { current, previous }: { current: number; previous: number | null },
    { allTime, since }: { allTime: boolean; since?: string | null },
  ) => {
    if (allTime) return t('Since the website started');

    if (since) return t('Views counted from {{date}}', { date: format.date(`${since}T12:00:00`) });

    if (previous === null) return t('Daily views are kept 13 months');

    if (previous === 0) return t('None in the period before');

    const change = Math.round(((current - previous) / previous) * 100);

    if (change === 0) return t('Same as the period before');

    return t('{{arrow}} {{change}}% vs the period before', {
      arrow: change < 0 ? '↓' : '↑',
      change: Math.abs(change),
    });
  };
};
