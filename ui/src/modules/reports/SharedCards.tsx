import { useT } from '~/i18n/i18n.ts';
import { ActivityChart } from './ActivityChart.tsx';
import { filteredList, ownRules } from './AttentionCards.tsx';
import { CategoriesCard } from './CategoriesCard.tsx';
import { StatusBars } from './charts.tsx';
import { DashboardCard } from './DashboardCard.tsx';
import { HeatmapChart } from './HeatmapChart.tsx';
import { PeriodCard, type ReportSource } from './PeriodCard.tsx';
import {
  activitySheet,
  heatmapSheet,
  type Reports,
  statusesSheet,
  viewsSheet,
} from './reportSheets.ts';
import { ViewsChart } from './ViewsChart.tsx';
import { cardBook } from './workbooks.ts';

/** Views in the card's days; a bar opens the posts read in it. */
export const ViewsCard = ({ source, className }: { source: ReportSource; className?: string }) => {
  const t = useT();

  return (
    <PeriodCard
      card="views"
      title={t('Views')}
      source={source}
      className={className}
      countsViews
      exportAs={({ data }) => cardBook((text) => viewsSheet(data.viewsSeries, text))}
    >
      {({ data, input }) => <ViewsChart source={source} input={input} series={data.viewsSeries} />}
    </PeriodCard>
  );
};

/** Posts in each status now, whatever the period; a status opens the list of them. */
const StatusCard = ({
  source: { websiteId, authorId, categoryId },
  statuses,
}: {
  source: ReportSource;
  statuses: Reports['statuses'];
}) => {
  const t = useT();

  return (
    <DashboardCard
      title={t('Posts by status')}
      actions={<span className="text-xs text-muted-foreground">{t('Now')}</span>}
      exportAs={cardBook((text) => statusesSheet(statuses, text))}
    >
      <StatusBars
        statuses={statuses}
        linkTo={(status) =>
          filteredList(websiteId, 'posts', { status, ...ownRules({ authorId, categoryId }) })
        }
      />
    </DashboardCard>
  );
};

/**
 * Posts per day, week or month, views, and posts by status. A writer's are theirs, against what
 * the website's writers average.
 */
export const ActivityCards = ({
  source,
  statuses,
}: {
  source: ReportSource;
  statuses: Reports['statuses'];
}) => {
  const t = useT();

  return (
    <>
      <PeriodCard
        card="activity"
        title={source.authorId ? t("Published against the writers' average") : t('Post activity')}
        source={source}
        exportAs={({ data, writer }) =>
          cardBook((text) => activitySheet(data.activity, text, writer?.deskPublished))
        }
      >
        {({ data, writer, input }) => (
          <ActivityChart
            source={source}
            input={input}
            series={data.activity}
            desk={writer?.deskPublished}
          />
        )}
      </PeriodCard>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <ViewsCard source={source} className="xl:col-span-2" />
        <StatusCard source={source} statuses={statuses} />
      </div>
    </>
  );
};

/** The weekdays and hours posts go live. */
export const TimesCard = ({ source }: { source: ReportSource }) => {
  const t = useT();

  return (
    <PeriodCard
      card="times"
      title={t('When posts go live')}
      source={source}
      exportAs={({ data }) => cardBook((text) => heatmapSheet(data.heatmap, text))}
    >
      {({ data, input }) => <HeatmapChart source={source} input={input} cells={data.heatmap} />}
    </PeriodCard>
  );
};

/** When posts go live, and posts and views by category. */
export const TimingCards = ({ source }: { source: ReportSource }) => (
  <>
    <TimesCard source={source} />
    <CategoriesCard source={source} />
  </>
);
