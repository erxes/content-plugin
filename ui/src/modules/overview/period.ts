/** The periods the overview offers, as its address keeps them (`?period=`). */
export const PERIODS = ['7d', '30d', '90d', 'year', 'all', 'custom'] as const;

export type Period = (typeof PERIODS)[number];

/** English source text for each period. */
export const PERIOD_LABELS: Record<Period, string> = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
  year: 'This year',
  all: 'All time',
  custom: 'Custom range',
};

const DAYS: Partial<Record<Period, number>> = { '7d': 7, '30d': 30, '90d': 90 };

/** A calendar day's start in UTC, where daily views are counted. */
const startOfDay = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month, day));

const endOfDay = (date: Date) =>
  new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999));

/**
 * The range the overview asks for: rolling days ending today, this year, all time (no start),
 * or the days picked. Days are UTC days, as views are counted, so 7 days is 7 of them wherever
 * the member is; a range starts at a day's start, so it stays the same all day and the overview
 * is not asked again on every render. A custom range without both days is 30 days.
 */
export const rangeOf = (
  period: Period,
  picked: { from: Date | null; to: Date | null },
  now = new Date(),
): { from?: Date; to?: Date } => {
  if (period === 'all') return {};

  if (period === 'year') return { from: startOfDay(now.getUTCFullYear(), 0, 1) };

  if (period === 'custom' && picked.from && picked.to) {
    const { from } = picked;

    return {
      from: startOfDay(from.getFullYear(), from.getMonth(), from.getDate()),
      to: endOfDay(picked.to),
    };
  }

  const days = DAYS[period] ?? 30;

  return {
    from: startOfDay(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1)),
  };
};
