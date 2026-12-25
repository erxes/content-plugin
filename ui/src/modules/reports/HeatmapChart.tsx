import { cn, useFormat } from 'erxes-ui';
import { useState } from 'react';
import { useT } from '~/i18n/i18n.ts';
import { ChartPosts } from './ChartPosts.tsx';
import type { RangeInput, ReportSource } from './PeriodCard.tsx';

/** Shades of the heatmap, light to dark, by a cell's share of the busiest. */
const SHADES = ['bg-primary/15', 'bg-primary/35', 'bg-primary/55', 'bg-primary/75', 'bg-primary'];

/** A Monday, to name each weekday in the member's language. */
const MONDAY = new Date(2024, 0, 1, 12);

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

interface Cell {
  weekday: number;
  hour: number;
}

/** A weekday's name, Monday 1 to Sunday 7, in the member's language. */
const useWeekday = () => {
  const format = useFormat();

  return (day: number) => format.date(new Date(MONDAY.getTime() + (day - 1) * 86_400_000), 'EEE');
};

const hourText = (hour: number) => String(hour).padStart(2, '0');

/**
 * When posts went live, as a grid of weekdays by hours; the more posts, the darker a cell, and
 * each names its weekday, hour and posts. A cell with posts can be picked.
 */
const Heatmap = ({
  cells,
  picked,
  onPick,
}: {
  cells: (Cell & { posts: number })[];
  picked?: Cell;
  onPick: (cell: Cell) => void;
}) => {
  const t = useT();
  const format = useFormat();
  const counts = new Map(cells.map((cell) => [`${cell.weekday}:${cell.hour}`, cell.posts]));
  const highest = Math.max(...cells.map((cell) => cell.posts), 1);

  const weekday = useWeekday();

  return (
    // The cells narrow to fit: a region that scrolls sideways would need keyboard focus.
    <figure className="flex flex-col gap-1 p-4">
      <div className="flex flex-col gap-0.5">
        {WEEKDAYS.map((day) => (
          <div key={day} className="flex gap-0.5">
            <span className="w-10 shrink-0 text-xs leading-6 text-muted-foreground">
              {weekday(day)}
            </span>
            {HOURS.map((hour) => {
              const posts = counts.get(`${day}:${hour}`) ?? 0;
              const shade = SHADES[Math.min(Math.ceil((posts / highest) * 5) - 1, 4)];

              const text = t('{{day}} {{hour}}:00: {{posts}} posts', {
                day: weekday(day),
                hour: hourText(hour),
                posts: format.number(posts),
              });

              if (!posts) {
                return (
                  // The count is the cell's text for screen readers; a plain span may not carry a label.
                  <span key={hour} title={text} className="h-6 flex-1 rounded-xs bg-muted">
                    <span className="sr-only">{text}</span>
                  </span>
                );
              }

              const isPicked = picked?.weekday === day && picked.hour === hour;

              return (
                <button
                  key={hour}
                  type="button"
                  title={text}
                  aria-label={text}
                  aria-expanded={isPicked}
                  onClick={() => onPick({ weekday: day, hour })}
                  className={cn(
                    'h-6 min-w-0 flex-1 cursor-pointer rounded-xs hover:ring-2 hover:ring-ring focus-visible:outline-2 focus-visible:outline-ring',
                    shade,
                    isPicked && 'ring-2 ring-foreground',
                  )}
                />
              );
            })}
          </div>
        ))}
        <div className="flex gap-0.5" aria-hidden>
          <span className="w-10 shrink-0" />
          {HOURS.map((hour) => (
            <span key={hour} className="flex-1 text-xs text-muted-foreground">
              {hour % 6 ? '' : hourText(hour)}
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

/** The heatmap, and under it the posts that went live in the weekday's hour picked. */
export const HeatmapChart = ({
  source,
  input,
  cells,
}: {
  source: ReportSource;
  input: RangeInput;
  cells: (Cell & { posts: number })[];
}) => {
  const weekday = useWeekday();
  const [picked, setPicked] = useState<Cell>();

  return (
    <>
      <Heatmap
        cells={cells}
        picked={picked}
        onPick={(cell) =>
          setPicked((now) =>
            now?.weekday === cell.weekday && now.hour === cell.hour ? undefined : cell,
          )
        }
      />
      {picked && (
        <ChartPosts
          key={`${picked.weekday}-${picked.hour}`}
          source={source}
          input={input}
          part={{ by: 'published', ...picked }}
          title={`${weekday(picked.weekday)} ${hourText(picked.hour)}:00`}
          onClose={() => setPicked(undefined)}
        />
      )}
    </>
  );
};
