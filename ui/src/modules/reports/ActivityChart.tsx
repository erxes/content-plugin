import { Button, useFormat } from 'erxes-ui';
import { useState } from 'react';
import { useT } from '~/i18n/i18n.ts';
import type { Series } from './BarsChart.tsx';
import { ChartPosts } from './ChartPosts.tsx';
import { type Bucket, PeriodChart } from './PeriodChart.tsx';
import type { RangeInput, ReportSource } from './PeriodCard.tsx';

const COLORS = { created: 'var(--chart-1)', published: 'var(--primary)' };

/** The posts gone live in a bar, or written in it; without a bar, in all of the card's days. */
export const WrittenPosts = ({
  source,
  input,
  bar,
  counts,
  title,
  onClose,
}: {
  source: ReportSource;
  input: RangeInput;
  bar?: { bar: string; bucket: Bucket };
  /** How many posts were written, and how many went live. */
  counts: Partial<Record<'created' | 'published', number | undefined>>;
  title: string;
  onClose?: () => void;
}) => {
  const t = useT();
  const format = useFormat();

  // Nothing went live but something was written: what was written.
  const [by, setBy] = useState<'published' | 'created'>(
    !counts.published && counts.created ? 'created' : 'published',
  );

  return (
    <ChartPosts
      source={source}
      input={input}
      part={{ by, ...bar }}
      title={title}
      onClose={onClose}
      actions={(['published', 'created'] as const).map((each) => (
        <Button
          key={each}
          variant={each === by ? 'secondary' : 'ghost'}
          size="sm"
          aria-pressed={each === by}
          onClick={() => setBy(each)}
        >
          {t(each === 'published' ? 'Published' : 'Written')} {format.number(counts[each] ?? 0)}
        </Button>
      ))}
    />
  );
};

/**
 * Posts written and going live in each day, week or month; a bar opens them. With `desk`, only
 * the live posts show, with what a writer averages as a line.
 */
export const ActivityChart = ({
  source,
  input,
  series: { bucket, bars },
  desk,
}: {
  source: ReportSource;
  input: RangeInput;
  series: { bucket: Bucket; bars: { from: string; created: number; published: number }[] };
  desk?: number[];
}) => {
  const t = useT();
  const format = useFormat();
  const published: Series = { key: 'published', label: t('Published'), color: COLORS.published };

  const series: Series[] = desk
    ? [
        published,
        {
          key: 'average',
          label: t("Writers' average"),
          color: 'var(--muted-foreground)',
          line: true,
        },
      ]
    : [{ key: 'created', label: t('Written'), color: COLORS.created }, published];

  return (
    <PeriodChart
      bucket={bucket}
      rows={bars.map((bar, index) => ({ ...bar, average: desk?.[index] }))}
      series={series}
      describe={(day, row) =>
        desk
          ? t('{{day}}: {{published}} published, writers average {{average}}', {
              day,
              published: format.number(row.published ?? 0),
              average: format.number(row.average ?? 0),
            })
          : t('{{day}}: {{created}} written, {{published}} published', {
              day,
              created: format.number(row.created ?? 0),
              published: format.number(row.published ?? 0),
            })
      }
    >
      {({ row, title, close }) => (
        <WrittenPosts
          key={row.from}
          source={source}
          input={input}
          bar={{ bar: row.from, bucket }}
          counts={{ created: row.created, published: row.published }}
          title={title}
          onClose={close}
        />
      )}
    </PeriodChart>
  );
};
