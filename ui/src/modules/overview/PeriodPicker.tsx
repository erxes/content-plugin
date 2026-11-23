import { IconCalendar } from '@tabler/icons-react';
import { DatePicker, Select } from 'erxes-ui';
import { parseAsIsoDate, parseAsStringLiteral, useQueryStates } from 'nuqs';
import { useT } from '~/i18n/i18n.ts';
import { type Period, PERIOD_LABELS, PERIODS, rangeOf } from './period.ts';

const periodQuery = {
  period: parseAsStringLiteral(PERIODS).withDefault('30d'),
  from: parseAsIsoDate,
  to: parseAsIsoDate,
};

/** The period the address names, and the range it covers; 30 days when it names none. */
export const usePeriod = () => {
  const [{ period, from, to }, setQuery] = useQueryStates(periodQuery);

  return {
    period,
    picked: { from, to },
    range: rangeOf(period, { from, to }),
    setPeriod: (next: Period) =>
      void setQuery(next === 'custom' ? { period: next } : { period: next, from: null, to: null }),
    setPicked: (next: { from: Date | null; to: Date | null }) => void setQuery(next),
  };
};

type PeriodState = ReturnType<typeof usePeriod>;

/** A picked range: both days, or the first one alone while the second is being picked. */
const pickedOf = (value: unknown) => {
  if (!value || value instanceof Date || Array.isArray(value) || typeof value !== 'object') {
    return { from: null, to: null };
  }

  const from = 'from' in value && value.from instanceof Date ? value.from : null;
  const to = 'to' in value && value.to instanceof Date ? value.to : null;

  return { from, to };
};

/**
 * The overview's one control, as eCommerce's: the period it covers, and for a custom range,
 * core's range calendar beside it.
 */
export const PeriodPicker = ({ state }: { state: PeriodState }) => {
  const t = useT();

  return (
    <div className="flex items-center gap-2">
      {state.period === 'custom' && (
        <DatePicker
          mode="range"
          aria-label={t('Custom range')}
          value={state.picked.from ? { from: state.picked.from, to: state.picked.to } : undefined}
          onChange={(value) => state.setPicked(pickedOf(value))}
        />
      )}
      <Select
        value={state.period}
        onValueChange={(value: string) =>
          state.setPeriod(PERIODS.find((period) => period === value) ?? '30d')
        }
      >
        <Select.Trigger aria-label={t('Date range')} className="w-40">
          <IconCalendar />
          <Select.Value />
        </Select.Trigger>
        <Select.Content>
          {PERIODS.map((period) => (
            <Select.Item key={period} value={period}>
              {t(PERIOD_LABELS[period])}
            </Select.Item>
          ))}
        </Select.Content>
      </Select>
    </div>
  );
};
