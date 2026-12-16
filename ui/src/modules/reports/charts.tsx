import { cn, useFormat } from 'erxes-ui';
import { Link } from 'react-router-dom';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useT } from '~/i18n/i18n.ts';

/** Shades of the heatmap, light to dark, by a cell's share of the busiest. */
const SHADES = ['bg-primary/15', 'bg-primary/35', 'bg-primary/55', 'bg-primary/75', 'bg-primary'];

/** A Monday, to name each weekday in the member's language. */
const MONDAY = new Date(2024, 0, 1, 12);

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

/**
 * When posts went live, as a grid of weekdays by hours; the more posts, the darker a cell, and
 * each names its weekday, hour and posts.
 */
export const Heatmap = ({
  cells,
}: {
  cells: { weekday: number; hour: number; posts: number }[];
}) => {
  const t = useT();
  const format = useFormat();
  const counts = new Map(cells.map((cell) => [`${cell.weekday}:${cell.hour}`, cell.posts]));
  const highest = Math.max(...cells.map((cell) => cell.posts), 1);

  const weekday = (day: number) =>
    format.date(new Date(MONDAY.getTime() + (day - 1) * 86_400_000), 'EEE');

  return (
    // The cells narrow to fit: a region that scrolls sideways would need keyboard focus.
    <figure className="flex flex-col gap-1 p-4">
      <div className="flex flex-col gap-0.5">
        {WEEKDAYS.map((day) => (
          <div key={day} className="flex gap-0.5">
            <span className="w-10 shrink-0 text-xs leading-4 text-muted-foreground">
              {weekday(day)}
            </span>
            {HOURS.map((hour) => {
              const posts = counts.get(`${day}:${hour}`) ?? 0;
              const shade = SHADES[Math.min(Math.ceil((posts / highest) * 5) - 1, 4)];

              const text = t('{{day}} {{hour}}:00: {{posts}} posts', {
                day: weekday(day),
                hour: String(hour).padStart(2, '0'),
                posts: format.number(posts),
              });

              return (
                // The count is the cell's text for screen readers; a plain span may not carry a label.
                <span
                  key={`${day}-${hour}`}
                  title={text}
                  className={cn('h-4 flex-1 rounded-xs', posts ? shade : 'bg-muted')}
                >
                  <span className="sr-only">{text}</span>
                </span>
              );
            })}
          </div>
        ))}
        <div className="flex gap-0.5" aria-hidden>
          <span className="w-10 shrink-0" />
          {HOURS.map((hour) => (
            <span key={hour} className="flex-1 text-xs text-muted-foreground">
              {hour % 6 ? '' : String(hour).padStart(2, '0')}
            </span>
          ))}
        </div>
      </div>
      <figcaption className="flex items-center gap-1 text-xs text-muted-foreground">
        {t('Fewer posts')}
        {SHADES.map((shade) => (
          <span key={shade} className={cn('size-3 rounded-xs', shade)} aria-hidden />
        ))}
        {t('More posts')}
      </figcaption>
    </figure>
  );
};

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
      <span className="sr-only">
        {t('Views over the last 14 days: {{views}}', { views: values.join(', ') })}
      </span>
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
