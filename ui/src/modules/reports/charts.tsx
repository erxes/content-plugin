import { useFormat } from 'erxes-ui';
import { Link } from 'react-router-dom';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useT } from '~/i18n/i18n.ts';

/** A post's views day by day as a small line, for its row. */
export const Sparkline = ({ values }: { values: number[] }) => {
  const t = useT();
  const highest = Math.max(...values, 1);
  const step = values.length > 1 ? 80 / (values.length - 1) : 0;

  const points = values
    .map((value, index) => `${String(index * step)},${String(22 - (value / highest) * 20)}`)
    .join(' ');

  return (
    <span className="block">
      <span className="sr-only">{t('Views by day: {{views}}', { views: values.join(', ') })}</span>
      <svg viewBox="0 0 80 24" className="h-6 w-20 text-primary" aria-hidden>
        <polyline
          points={points}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </span>
  );
};

/** Posts in each status now, as bars that each open the list of them. */
export const StatusBars = ({
  statuses,
  linkTo,
}: {
  statuses: { status: string; posts: number }[];
  linkTo: (status: string) => string;
}) => {
  const format = useFormat();
  const highest = Math.max(...statuses.map((row) => row.posts), 1);

  return (
    <ul className="flex flex-col gap-1 p-2">
      {statuses.map((row) => (
        <li key={row.status}>
          <Link
            to={linkTo(row.status)}
            className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring/70"
          >
            <span className="w-24 shrink-0">
              <StatusBadge status={row.status} />
            </span>
            <span className="h-2 flex-1 rounded-full bg-muted">
              <span
                className="block h-2 w-(--bar) rounded-full bg-primary"
                style={{ '--bar': `${String((row.posts / highest) * 100)}%` }}
              />
            </span>
            <span className="w-12 shrink-0 text-right text-sm tabular-nums">
              {format.number(row.posts)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
};
