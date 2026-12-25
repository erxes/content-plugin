import { Skeleton, useFormat } from 'erxes-ui';
import { lazy, type ReactNode, Suspense, useState } from 'react';
import { useT } from '~/i18n/i18n.ts';
import { BarsChart, type BarsChartProps, type ChartRow, type Series } from './BarsChart.tsx';

// recharts loads with the first chart, not with every page of the plugin.
const LoadedChart = lazy(async () => {
  const recharts = await import('recharts');

  return { default: (props: BarsChartProps) => <BarsChart recharts={recharts} {...props} /> };
});

export type Bucket = 'day' | 'week' | 'month';

/** How a bar's date reads: its day, its week's Monday, or its month. */
const PATTERNS: Record<Bucket, string> = { day: 'MMM d', week: 'MMM d', month: 'MMM yyyy' };

/** How a bar's date reads under it (`label`), and named in full (`named`). */
const useBarLabel = (bucket: Bucket) => {
  const t = useT();
  const format = useFormat();
  // A UTC day as a local date at noon, so no time zone moves it to the day before.
  const label = (day: string) => format.date(new Date(`${day}T12:00:00`), PATTERNS[bucket]);

  return {
    label,
    named: (day: string) =>
      bucket === 'week' ? t('Week of {{day}}', { day: label(day) }) : label(day),
  };
};

/**
 * Figures over a period's days, weeks or months. Clicking a bar picks it, and `children` shows
 * under the chart what it counts; clicking it again closes that. Tab moves through the bars.
 */
export const PeriodChart = ({
  bucket,
  rows,
  series,
  describe,
  children,
}: {
  bucket: Bucket;
  rows: ChartRow[];
  series: Series[];
  /** A bar in words, given its date: its figures. */
  describe: (day: string, row: ChartRow) => string;
  children: (picked: { row: ChartRow; title: string; close: () => void }) => ReactNode;
}) => {
  const t = useT();
  const { label, named } = useBarLabel(bucket);
  const [picked, setPicked] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const row = rows.find((each) => each.from === picked);

  const pick = (day: string) => setPicked((now) => (now === day ? undefined : day));

  return (
    <>
      {/* A click focuses a layer of the chart, which the picked bar already shows. */}
      <figure className="relative flex flex-col gap-2 p-4 [&_g]:outline-hidden">
        <Suspense fallback={<Skeleton className="h-56" />}>
          <LoadedChart
            rows={rows}
            series={series}
            label={label}
            named={named}
            marked={focused ?? picked}
            onPick={pick}
          />
        </Suspense>
        <ul className="sr-only">
          {rows.map((each) => (
            <li key={each.from}>
              <button
                type="button"
                aria-expanded={each.from === picked}
                onClick={() => pick(each.from)}
                onFocus={() => setFocused(each.from)}
                onBlur={() => setFocused(undefined)}
              >
                {describe(named(each.from), each)}
              </button>
            </li>
          ))}
        </ul>
        <figcaption className="text-xs text-muted-foreground">
          {t('Click a bar to see its posts.')}
        </figcaption>
      </figure>
      {row && children({ row, title: named(row.from), close: () => setPicked(undefined) })}
    </>
  );
};
