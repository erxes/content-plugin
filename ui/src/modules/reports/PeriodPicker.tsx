import { IconCalendar } from '@tabler/icons-react';
import { cn, DatePicker, localTimeZone, Select } from 'erxes-ui';
import { parseAsIsoDate, parseAsStringLiteral, useQueryStates } from 'nuqs';
import { useT } from '~/i18n/i18n.ts';
import { type Period, PERIOD_LABELS, PERIODS, rangeOf } from './period.ts';

const periodQuery = {
  period: parseAsStringLiteral(PERIODS).withDefault('30d'),
  from: parseAsIsoDate,
  to: parseAsIsoDate,
};

interface Picked {
  from: Date | null;
  to: Date | null;
}

/** A range as a report asks for it: weeks and hours as the member lives them, in their time zone. */
const inputOf = (range: { from?: Date; to?: Date }) => ({
  ...range,
  timeZone: localTimeZone() ?? 'UTC',
});

/** The period the address names, and the range it covers; 30 days when it names none. */
export const usePeriod = () => {
  const [{ period, from, to }, setQuery] = useQueryStates(periodQuery);

  return {
    period,
    picked: { from, to },
    range: rangeOf(period, { from, to }),
    setPeriod: (next: Period) =>
      void setQuery(next === 'custom' ? { period: next } : { period: next, from: null, to: null }),
    /** Days picked on the calendar: a custom range of them. */
    setPicked: (next: Picked) => void setQuery({ period: 'custom', ...next }),
  };
};

/** The period the address names, as a report asks for it. */
export const useReportPeriod = () => {
  const period = usePeriod();

  return { period, input: inputOf(period.range) };
};

/** The cards of a report that keep days of their own, as the address names them. */
export type PeriodCardName =
  | 'activity'
  | 'views'
  | 'top'
  | 'times'
  | 'categories'
  | 'writers'
  | 'posts'
  | 'quality'
  | 'history';

const cardQuery = {
  period: parseAsStringLiteral(PERIODS),
  from: parseAsIsoDate,
  to: parseAsIsoDate,
};

/**
 * One card's period: its own once picked (`?views=7d`), and the page's until then. `own` says
 * which; `setPeriod(null)` follows the page again.
 */
export const useCardPeriod = (card: PeriodCardName) => {
  const page = usePeriod();

  const [{ period, from, to }, setQuery] = useQueryStates(cardQuery, {
    urlKeys: { period: card, from: `${card}-from`, to: `${card}-to` },
  });

  const picked = { from, to };
  const range = period ? rangeOf(period, picked) : page.range;

  return {
    own: period !== null,
    period: period ?? page.period,
    picked: period ? picked : page.picked,
    range,
    input: inputOf(range),
    setPeriod: (next: Period | null) =>
      void setQuery(next === 'custom' ? { period: next } : { period: next, from: null, to: null }),
    setPicked: (next: Picked) => void setQuery({ period: 'custom', ...next }),
  };
};

type PeriodState = Pick<ReturnType<typeof usePeriod>, 'period' | 'picked' | 'range' | 'setPicked'>;

/** A picked range: both days, or the first one alone while the second is being picked. */
const pickedOf = (value: unknown) => {
  if (!value || value instanceof Date || Array.isArray(value) || typeof value !== 'object') {
    return { from: null, to: null };
  }

  const from = 'from' in value && value.from instanceof Date ? value.from : null;
  const to = 'to' in value && value.to instanceof Date ? value.to : null;

  return { from, to };
};

/** A range's UTC day as the same day on the member's calendar. */
const calendarDay = (date: Date) =>
  new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());

/** The days the calendar shows: those picked, else the period's first and last. */
const shownDays = (state: PeriodState) => {
  if (state.period === 'custom' && state.picked.from) {
    return { from: state.picked.from, to: state.picked.to ?? undefined };
  }

  if (!state.range.from) return undefined;

  return { from: calendarDay(state.range.from), to: calendarDay(state.range.to ?? new Date()) };
};

/**
 * Core's range calendar, showing the period's first and last day: as wide as its dates, which are
 * long in Mongolian, and on two lines where they don't fit.
 */
const PeriodDays = ({ state }: { state: PeriodState }) => {
  const t = useT();

  return (
    <div className="w-max max-w-full">
      <DatePicker
        mode="range"
        aria-label={t('Custom range')}
        value={shownDays(state)}
        onChange={(value) => state.setPicked(pickedOf(value))}
        className="h-auto min-h-7 whitespace-normal"
      />
    </div>
  );
};

const PeriodItems = () => {
  const t = useT();

  return PERIODS.map((period) => (
    <Select.Item key={period} value={period}>
      {t(PERIOD_LABELS[period])}
    </Select.Item>
  ));
};

/** A picker's value that follows the page's period. */
const AS_PAGE = 'page';

/**
 * A card's own dates: a period, or days picked on the calendar. Until one is picked the card
 * follows the page's, and says so muted.
 */
export const CardPeriodPicker = ({
  title,
  state,
}: {
  /** The card's title, already translated. */
  title: string;
  state: ReturnType<typeof useCardPeriod>;
}) => {
  const t = useT();

  return (
    <>
      {state.own && state.period === 'custom' && <PeriodDays state={state} />}
      <Select
        value={state.own ? state.period : AS_PAGE}
        onValueChange={(value: string) =>
          state.setPeriod(PERIODS.find((period) => period === value) ?? null)
        }
      >
        <Select.Trigger aria-label={t('Dates of {{card}}', { card: title })} className="w-auto">
          <IconCalendar />
          <span className={cn(!state.own && 'text-muted-foreground')}>
            {t(PERIOD_LABELS[state.period])}
          </span>
        </Select.Trigger>
        <Select.Content>
          <Select.Item value={AS_PAGE}>{t('Same as the page')}</Select.Item>
          <PeriodItems />
        </Select.Content>
      </Select>
    </>
  );
};

/**
 * A report page's control, as eCommerce's: the period it covers, and core's range calendar beside
 * it showing its first and last day. Picking days on the calendar makes a custom range. The cards
 * follow it, but those with dates of their own.
 */
export const PeriodPicker = ({ state }: { state: ReturnType<typeof usePeriod> }) => {
  const t = useT();

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
      {/* On a phone, only a custom range shows its days: the period's name says the rest. */}
      <div className={state.period === 'custom' ? 'max-w-full' : 'hidden md:block'}>
        <PeriodDays state={state} />
      </div>
      <Select
        value={state.period}
        onValueChange={(value: string) =>
          state.setPeriod(PERIODS.find((period) => period === value) ?? '30d')
        }
      >
        <Select.Trigger aria-label={t('Date range')} className="w-auto">
          <IconCalendar />
          <Select.Value />
        </Select.Trigger>
        <Select.Content>
          <PeriodItems />
        </Select.Content>
      </Select>
    </div>
  );
};
