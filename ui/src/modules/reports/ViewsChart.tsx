import { useFormat } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import { ChartPosts } from './ChartPosts.tsx';
import { type Bucket, PeriodChart } from './PeriodChart.tsx';
import type { RangeInput, ReportSource } from './PeriodCard.tsx';

/** Views in each day, week or month; a bar opens the posts read in it, the most read first. */
export const ViewsChart = ({
  source,
  input,
  series: { bucket, bars },
}: {
  source: ReportSource;
  input: RangeInput;
  series: { bucket: Bucket; bars: { from: string; views: number }[] };
}) => {
  const t = useT();
  const format = useFormat();

  return (
    <PeriodChart
      bucket={bucket}
      rows={bars}
      series={[{ key: 'views', label: t('Views'), color: 'var(--primary)' }]}
      describe={(day, row) =>
        t('{{day}}: {{views}} views', { day, views: format.number(row.views ?? 0) })
      }
    >
      {({ row, title, close }) => (
        <ChartPosts
          key={row.from}
          source={source}
          input={input}
          part={{ by: 'viewed', bar: row.from, bucket }}
          title={title}
          onClose={close}
        />
      )}
    </PeriodChart>
  );
};
