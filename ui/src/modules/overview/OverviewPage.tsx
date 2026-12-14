import {
  IconEye,
  IconFileText,
  IconLayoutDashboard,
  IconPencil,
  IconSend,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Spinner, useFormat } from 'erxes-ui';
import { ContentPage } from '~/components/ContentPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import type { Outputs } from '~/lib/types.ts';
import { orpc } from '~/orpc.ts';
import { CardEmpty, DashboardCard } from './DashboardCard.tsx';
import {
  ComingUp,
  filteredList,
  MostViewed,
  NeedsAttention,
  RecentlyPublished,
} from './OverviewCards.tsx';
import { PeriodPicker, usePeriod } from './PeriodPicker.tsx';
import { StatCard } from './StatCard.tsx';
import { useChange } from './useChange.ts';
import { ViewsChart } from './ViewsChart.tsx';

type Data = Outputs['overview']['get'];

/** The range's figures, and the drafts each opening its list. */
const Stats = ({
  websiteId,
  data,
  allTime,
}: {
  websiteId: string;
  data: Data;
  allTime: boolean;
}) => {
  const t = useT();
  const format = useFormat();
  const change = useChange();

  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <StatCard
        label={t('Posts published')}
        value={format.number(data.published.current)}
        hint={change(data.published, { allTime })}
        icon={IconSend}
        tone="success"
      />
      <StatCard
        label={t('Views')}
        value={format.number(data.views.current)}
        hint={change(data.views, { allTime, since: data.views.since })}
        icon={IconEye}
        tone="info"
      />
      <StatCard
        label={t('Draft posts')}
        value={format.number(data.attention.drafts)}
        hint={t('Not on the website yet')}
        icon={IconPencil}
        tone="warning"
        to={filteredList(websiteId, 'posts', { status: 'draft' })}
      />
      <StatCard
        label={t('Draft pages')}
        value={format.number(data.attention.draftPages)}
        hint={t('Not on the website yet')}
        icon={IconFileText}
        to={filteredList(websiteId, 'pages', { status: 'draft' })}
      />
    </div>
  );
};

/**
 * `cms/:websiteId/overview`: the website at a glance, as eCommerce's overview, over the last 7,
 * 30 or 90 days, this year, all time or the days picked; the period lives in the address.
 */
export const OverviewPage = () => {
  const t = useT();
  const { websiteId, website } = useWebsite();
  const period = usePeriod();

  const { data } = useQuery(
    orpc.overview.get.queryOptions({ input: { websiteId, ...period.range } }),
  );

  return (
    <ContentPage
      icon={IconLayoutDashboard}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Overview' },
      ]}
      actions={<PeriodPicker state={period} />}
    >
      {data ? (
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          <Stats websiteId={websiteId} data={data} allTime={period.period === 'all'} />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <DashboardCard title={t('Views')} className="lg:col-span-2">
              {data.views.current ? (
                <ViewsChart series={data.viewsSeries} />
              ) : (
                <CardEmpty>{t('No views in this period.')}</CardEmpty>
              )}
            </DashboardCard>
            <NeedsAttention websiteId={websiteId} attention={data.attention} />
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <ComingUp websiteId={websiteId} upcoming={data.upcoming} />
            <MostViewed websiteId={websiteId} posts={data.mostViewed} />
            <RecentlyPublished websiteId={websiteId} />
          </div>
        </div>
      ) : (
        <Spinner className="m-6" />
      )}
    </ContentPage>
  );
};
