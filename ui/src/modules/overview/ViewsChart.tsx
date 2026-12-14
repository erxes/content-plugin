import { cn, useFormat } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';

/** A UTC day as a local date at noon, so no time zone moves it to the day before. */
const dateOf = (day: string) => new Date(`${day}T12:00:00`);

/** Up to this many bars, each carries its date under it; past it, the first and last do. */
const LABEL_EACH = 7;

export type Bucket = 'day' | 'week' | 'month';

/** English source text: the most views a bar holds, by what a bar is. */
const BUSIEST: Record<Bucket, string> = {
  day: 'Busiest day: {{views}} views',
  week: 'Busiest week: {{views}} views',
  month: 'Busiest month: {{views}} views',
};

/** How a bar's date reads: its day, its week's Monday, or its month. */
const PATTERNS: Record<Bucket, string> = { day: 'MMM d', week: 'MMM d', month: 'MMM yyyy' };

/** How a bar's date reads under it (`label`), and named in full (`named`). */
export const useBarLabel = (bucket: Bucket) => {
  const t = useT();
  const format = useFormat();
  const label = (day: string) => format.date(dateOf(day), PATTERNS[bucket]);

  return {
    label,
    named: (day: string) =>
      bucket === 'week' ? t('Week of {{day}}', { day: label(day) }) : label(day),
  };
};

/**
 * Views as bars of a day, a week or a month, each naming its date and its views. A bar without
 * views keeps a thin line, so the period reads as days even when few have views.
 */
export const ViewsChart = ({
  series: { bucket, bars },
}: {
  series: { bucket: Bucket; bars: { from: string; views: number }[] };
}) => {
  const t = useT();
  const format = useFormat();
  const { label, named } = useBarLabel(bucket);

  const series = bars.map((bar) => ({ day: bar.from, views: bar.views }));
  const highest = Math.max(...series.map((bar) => bar.views), 1);
  const first = series[0];
  const last = series.at(-1);
  const each = series.length <= LABEL_EACH;

  return (
    <figure className="flex flex-col gap-2 p-4">
      <ul
        className={cn('flex h-56 items-end border-b', each ? 'gap-3' : 'gap-0.5')}
        aria-label={t('Views')}
      >
        {series.map((bar) => {
          const text = t('{{day}}: {{views}} views', {
            day: named(bar.day),
            views: format.number(bar.views),
          });

          return (
            <li
              key={bar.day}
              title={text}
              aria-label={text}
              className="flex h-full min-w-0 flex-1 items-end justify-center"
            >
              {bar.views ? (
                <div
                  className="h-(--bar) w-full max-w-12 rounded-t-sm bg-primary/80 transition-colors hover:bg-primary"
                  style={{ '--bar': `${String(Math.max((bar.views / highest) * 100, 2))}%` }}
                />
              ) : (
                <div className="h-0.5 w-full max-w-12 rounded-full bg-border" />
              )}
            </li>
          );
        })}
      </ul>
      {each ? (
        <ol className="flex gap-3 text-xs text-muted-foreground" aria-hidden>
          {series.map((bar) => (
            <li key={bar.day} className="min-w-0 flex-1 truncate text-center">
              {label(bar.day)}
            </li>
          ))}
        </ol>
      ) : (
        first &&
        last && (
          <p className="flex justify-between text-xs text-muted-foreground" aria-hidden>
            <span>{label(first.day)}</span>
            <span>{label(last.day)}</span>
          </p>
        )
      )}
      <figcaption className="text-xs text-muted-foreground">
        {t(BUSIEST[bucket], { views: format.number(highest) })}
      </figcaption>
    </figure>
  );
};
