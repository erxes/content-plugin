import { IconClock, IconEye, IconPencil, IconSend } from '@tabler/icons-react';
import { useFormat } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import { filteredList } from './AttentionCards.tsx';
import { DashboardCard } from './DashboardCard.tsx';
import { CategoriesCard } from './ReportCards.tsx';
import { StatCard } from './StatCard.tsx';
import { TopPostsCard } from './TopPostsCard.tsx';
import { ViewsChart } from './ViewsChart.tsx';
import { type Reports, viewsSheet } from './reportSheets.ts';
import { cardBook } from './workbooks.ts';

/**
 * A company website's report over the period: what went live, how much it was read, what waits,
 * the views day by day, the most read posts and each category's. A newsroom's report adds the
 * writers, the review step, content health and the audit log.
 */
export const CompanyReport = ({ websiteId, data }: { websiteId: string; data: Reports }) => {
  const t = useT();
  const format = useFormat();
  const { summary } = data;

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          label={t('Posts published')}
          value={format.number(summary.published)}
          icon={IconSend}
          tone="success"
        />
        <StatCard
          label={t('Views')}
          value={format.number(summary.views)}
          icon={IconEye}
          tone="info"
        />
        <StatCard
          label={t('Drafts open')}
          value={format.number(summary.drafts)}
          icon={IconPencil}
          tone="warning"
          to={filteredList(websiteId, 'posts', { status: 'draft' })}
        />
        <StatCard
          label={t('Scheduled')}
          value={format.number(summary.scheduled)}
          icon={IconClock}
          tone="info"
          to={filteredList(websiteId, 'posts', { status: 'scheduled' })}
        />
      </div>
      <DashboardCard
        title={t('Views')}
        exportAs={cardBook((text) => viewsSheet(data.viewsSeries, text))}
      >
        <ViewsChart series={data.viewsSeries} />
      </DashboardCard>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <TopPostsCard websiteId={websiteId} posts={data.topPosts} showAuthor={false} />
        <CategoriesCard categories={data.categories} />
      </div>
    </>
  );
};
