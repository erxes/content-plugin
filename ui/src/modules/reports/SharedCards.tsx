import { localTimeZone, useFormat } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import { DashboardCard } from './DashboardCard.tsx';
import { filteredList } from './AttentionCards.tsx';
import { usePeriod } from './PeriodPicker.tsx';
import { ViewsChart } from './ViewsChart.tsx';
import { ActivityChart } from './ActivityChart.tsx';
import { Heatmap, StatusBars } from './charts.tsx';
import { CategoriesCard } from './ReportCards.tsx';
import {
  activitySheet,
  heatmapSheet,
  type Reports,
  statusesSheet,
  viewsSheet,
} from './reportSheets.ts';
import { cardBook } from './workbooks.ts';

/** The period the address names, as a report asks for it. */
export const useReportPeriod = () => {
  const period = usePeriod();

  // Weeks and hours as the member lives them, in their browser's time zone.
  return { period, input: { ...period.range, timeZone: localTimeZone() ?? 'UTC' } };
};

/** A line saying since when views are counted, when the period starts before they are kept. */
export const ViewsSince = ({ since }: { since: string | null }) => {
  const t = useT();
  const format = useFormat();

  return since ? (
    <p className="text-sm text-muted-foreground">
      {t('Views counted from {{date}}', { date: format.date(`${since}T12:00:00`) })}
    </p>
  ) : null;
};

type ChartData = Pick<Reports, 'activity' | 'viewsSeries' | 'statuses' | 'heatmap' | 'categories'>;

/**
 * Posts per day, week or month, views, and posts by status. With `authorId`, a status opens the
 * writer's posts in it, and `desk` draws what a writer averages.
 */
export const ActivityCards = ({
  websiteId,
  data,
  authorId,
  desk,
}: {
  websiteId: string;
  data: Pick<ChartData, 'activity' | 'viewsSeries' | 'statuses'>;
  authorId?: string;
  desk?: number[];
}) => {
  const t = useT();

  return (
    <>
      <DashboardCard
        title={desk ? t("Published against the writers' average") : t('Post activity')}
        exportAs={cardBook((text) => activitySheet(data.activity, text, desk))}
      >
        <ActivityChart series={data.activity} desk={desk} />
      </DashboardCard>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <DashboardCard
          title={t('Views')}
          className="xl:col-span-2"
          exportAs={cardBook((text) => viewsSheet(data.viewsSeries, text))}
        >
          <ViewsChart series={data.viewsSeries} />
        </DashboardCard>
        <DashboardCard
          title={t('Posts by status')}
          exportAs={cardBook((text) => statusesSheet(data.statuses, text))}
        >
          <StatusBars
            statuses={data.statuses}
            linkTo={(status) =>
              filteredList(websiteId, 'posts', authorId ? { status, authorId } : { status })
            }
          />
        </DashboardCard>
      </div>
    </>
  );
};

/** When posts go live, and posts and views by category. */
export const TimingCards = ({ data }: { data: Pick<ChartData, 'heatmap' | 'categories'> }) => {
  const t = useT();

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <DashboardCard
        title={t('When posts go live')}
        exportAs={cardBook((text) => heatmapSheet(data.heatmap, text))}
      >
        <Heatmap cells={data.heatmap} />
      </DashboardCard>
      {/* Side by side, the heatmap sets the row's height and the categories scroll within it. */}
      <div className="relative xl:min-h-80">
        <CategoriesCard
          categories={data.categories}
          className="max-h-96 xl:absolute xl:inset-0 xl:max-h-none"
        />
      </div>
    </div>
  );
};

/** The charts a writer's report shows: `ActivityCards`, then `TimingCards`. */
export const SharedCards = (props: Parameters<typeof ActivityCards>[0] & { data: ChartData }) => (
  <>
    <ActivityCards {...props} />
    <TimingCards data={props.data} />
  </>
);
