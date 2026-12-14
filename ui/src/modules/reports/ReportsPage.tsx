import { IconChartBar } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Spinner } from 'erxes-ui';
import { ContentPage } from '~/components/ContentPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { PeriodPicker } from '@/overview/PeriodPicker.tsx';
import { AuditLogCard } from './AuditLogCard.tsx';
import { ExportButton } from './ExportButton.tsx';
import { HealthCard } from './HealthCard.tsx';
import { SharedCards, useReportPeriod, ViewsSince } from './SharedCards.tsx';
import { SummaryStats } from './SummaryStats.tsx';
import { TopPostsCard } from './TopPostsCard.tsx';
import { WritersCard } from './WritersCard.tsx';

/**
 * `reports`: for members who see everyone's posts (editors, admins and owners), the newsroom
 * over the period against the one before: output, views, statuses, the most read posts, the
 * writers, when posts go live, the categories, what to fix and who did what to posts. The period lives in the address,
 * as on the overview.
 */
export const ReportsPage = () => {
  const t = useT();
  const { websiteId, website } = useWebsite();
  const { period, input } = useReportPeriod();

  const { data } = useQuery(orpc.reports.get.queryOptions({ input: { websiteId, ...input } }));

  return (
    <ContentPage
      icon={IconChartBar}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Reports' },
      ]}
      actions={
        <>
          {data && (
            <ExportButton
              data={data}
              fileName={`${website?.name ?? 'website'} ${t('Reports')} ${period.period}`}
            />
          )}
          <PeriodPicker state={period} />
        </>
      }
    >
      {data ? (
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          <ViewsSince since={data.viewsSince} />
          <SummaryStats websiteId={websiteId} data={data} />
          <SharedCards websiteId={websiteId} data={data} />
          <TopPostsCard websiteId={websiteId} posts={data.topPosts} />
          <WritersCard websiteId={websiteId} writers={data.writers} />
          <HealthCard
            websiteId={websiteId}
            health={data.health}
            staleDrafts={data.summary.staleDrafts}
          />
          <AuditLogCard log={data.auditLog} />
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center">
          <Spinner />
        </div>
      )}
    </ContentPage>
  );
};
