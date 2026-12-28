import { sheet } from '@/reports/reportSheets.ts';
import type { Workbook } from '@/reports/workbooks.ts';
import {
  ACTION_LABELS,
  type ActivityList,
  type ActivityWords,
  changeText,
  membersIn,
  nameOf,
  OBJECT_LABELS,
} from './activityText.ts';

/** The log as a sheet, newest first, and a line saying when there were more entries. */
export const activityWorkbook = ({
  items,
  names,
  totalCount,
  dateTime,
}: ActivityList & Pick<ActivityWords, 'dateTime'>): Workbook => ({
  members: items.flatMap(membersIn),
  sheets: ({ t, memberName }) => {
    const words = { t, names, memberName, dateTime };
    const more = totalCount - items.length;

    return [
      sheet(
        t('Activity log'),
        [
          [t('When'), 18],
          [t('Who'), 28],
          [t('What happened'), 24],
          [t('Name'), 56],
          [t('Type'), 18],
          [t('Change'), 72],
        ],
        [
          ...items.map((entry) => [
            entry.at,
            entry.userId ? (memberName(entry.userId) ?? entry.userId) : t('Automatic'),
            t(ACTION_LABELS[entry.action]),
            nameOf(entry, words),
            t(OBJECT_LABELS[entry.objectType]),
            changeText(entry, words),
          ]),
          ...(more > 0
            ? [[null, null, null, t('{{count}} older events left out', { count: String(more) })]]
            : []),
        ],
        'yyyy-mm-dd hh:mm',
      ),
    ];
  },
});
