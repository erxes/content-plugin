import { cn, useFormat } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import { type Bucket, useBarLabel } from '@/overview/ViewsChart.tsx';

/** Up to this many bars, each carries its date under it; past it, the first and last do. */
const LABEL_EACH = 12;

interface Bar {
  from: string;
  created: number;
  published: number;
}

const height = (value: number, highest: number) =>
  `${String(value ? Math.max((value / highest) * 100, 2) : 0)}%`;

const Legend = ({ items }: { items: { label: string; swatch: string }[] }) => (
  <ul className="flex flex-wrap gap-4 text-xs text-muted-foreground">
    {items.map((item) => (
      <li key={item.label} className="flex items-center gap-1.5">
        <span className={cn('size-2.5 rounded-sm', item.swatch)} aria-hidden />
        {item.label}
      </li>
    ))}
  </ul>
);

/** Each bar's date under it, or the first and last when there are too many to read. */
const BarDates = ({ bucket, days }: { bucket: Bucket; days: string[] }) => {
  const { label } = useBarLabel(bucket);
  const first = days[0];
  const last = days.at(-1);

  if (days.length <= LABEL_EACH) {
    return (
      <ol className="flex gap-3 text-xs text-muted-foreground" aria-hidden>
        {days.map((day) => (
          <li key={day} className="min-w-0 flex-1 truncate text-center">
            {label(day)}
          </li>
        ))}
      </ol>
    );
  }

  return first && last ? (
    <p className="flex justify-between text-xs text-muted-foreground" aria-hidden>
      <span>{label(first)}</span>
      <span>{label(last)}</span>
    </p>
  ) : null;
};

/**
 * Posts written and going live in each day, week or month: a pale bar for written, a solid one
 * for live, each naming its date and figures. With `desk`, only the live posts show, with what a
 * writer averages as a line across each bar.
 */
export const ActivityChart = ({
  series: { bucket, bars },
  desk,
}: {
  series: { bucket: Bucket; bars: Bar[] };
  desk?: number[];
}) => {
  const t = useT();
  const format = useFormat();
  const { named } = useBarLabel(bucket);

  const highest = Math.max(
    ...bars.map((bar) => (desk ? bar.published : Math.max(bar.created, bar.published))),
    ...(desk ?? []),
    1,
  );

  const each = bars.length <= LABEL_EACH;

  return (
    <figure className="flex flex-col gap-3 p-4">
      <Legend
        items={[
          ...(desk ? [] : [{ label: t('Written'), swatch: 'bg-primary/30' }]),
          { label: t('Published'), swatch: 'bg-primary' },
          ...(desk ? [{ label: t("Writers' average"), swatch: 'h-0.5 bg-foreground' }] : []),
        ]}
      />
      <ul
        className={cn('flex h-48 items-end border-b', each ? 'gap-3' : 'gap-1')}
        aria-label={t('Posts')}
      >
        {bars.map((bar, index) => {
          const average = desk?.[index];

          const text = desk
            ? t('{{day}}: {{published}} published, writers average {{average}}', {
                day: named(bar.from),
                published: format.number(bar.published),
                average: format.number(average ?? 0),
              })
            : t('{{day}}: {{created}} written, {{published}} published', {
                day: named(bar.from),
                created: format.number(bar.created),
                published: format.number(bar.published),
              });

          return (
            <li
              key={bar.from}
              title={text}
              aria-label={text}
              className="relative flex h-full min-w-0 flex-1 items-end justify-center gap-0.5"
            >
              {!desk && (
                <div
                  className="h-(--bar) w-full max-w-5 rounded-t-sm bg-primary/30"
                  style={{ '--bar': height(bar.created, highest) }}
                />
              )}
              <div
                className="h-(--bar) w-full max-w-5 rounded-t-sm bg-primary"
                style={{ '--bar': height(bar.published, highest) }}
              />
              {average !== undefined && average > 0 && (
                <div
                  className="absolute bottom-(--bar) h-0.5 w-full max-w-10 bg-foreground"
                  style={{ '--bar': height(average, highest) }}
                />
              )}
            </li>
          );
        })}
      </ul>
      <BarDates bucket={bucket} days={bars.map((bar) => bar.from)} />
    </figure>
  );
};
