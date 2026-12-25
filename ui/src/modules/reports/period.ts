/** The periods the reports offer, as its address keeps them (`?period=`). */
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
 * The range a report asks for: rolling days ending today, this year, all time (no start),
 * or the days picked. Days are UTC days, as views are counted, so 7 days is 7 of them wherever
 * the member is; a range starts at a day's start, so it stays the same all day and the report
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

/** A range's first and last day as `yyyy-mm-dd`: no first day for all time, today as the last. */
export const daysOf = (range: { from?: Date; to?: Date }, now = new Date()) => ({
  from: range.from ? range.from.toISOString().slice(0, 10) : null,
  to: (range.to ?? now).toISOString().slice(0, 10),
});

/** The period a report's address names, kept as `?period=` and its days. */
const PERIOD_KEYS = ['period', 'from', 'to'];

/** The address part that opens a report on the same days as a card's. */
export const searchOf = ({
  period,
  picked,
}: {
  period: Period;
  picked: { from: Date | null; to: Date | null };
}) => {
  const params = new URLSearchParams({ period });

  if (period === 'custom') {
    for (const key of ['from', 'to'] as const) {
      const day = picked[key];

      if (day) params.set(key, day.toISOString().slice(0, 10));
    }
  }

  return `?${params.toString()}`;
};

/** The period part of an address, so the next report covers the same days; empty without one. */
export const periodSearch = (search: string) => {
  const params = new URLSearchParams(search);
  const kept = new URLSearchParams();

  for (const key of PERIOD_KEYS) {
    const value = params.get(key);

    if (value) kept.set(key, value);
  }

  const text = kept.toString();

  return text ? `?${text}` : '';
};
