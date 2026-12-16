import { IconChartBar } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Spinner } from 'erxes-ui';
import type { ReactNode } from 'react';
import { ContentPage } from '~/components/ContentPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { ComingUp, NeedsAttention } from './AttentionCards.tsx';
import { AuditLogCard } from './AuditLogCard.tsx';
import { ExportButton } from './ExportButton.tsx';
import { HealthCard } from './HealthCard.tsx';
import { PeriodPicker } from './PeriodPicker.tsx';
import type { Reports } from './reportSheets.ts';
import { ActivityCards, TimingCards, useReportPeriod, ViewsSince } from './SharedCards.tsx';
import { SummaryStats } from './SummaryStats.tsx';
import { TopPostsCard } from './TopPostsCard.tsx';
import { WritersCard } from './WritersCard.tsx';

/**
 * One of the website's report pages, under Reports in the sidebar: its crumbs, its own actions
 * and the period, which lives in the address and goes along from one page to the next.
 */
const ReportPage = ({
  name,
  actions,
  children,
}: {
  /** English source text; none for the overview. */
  name?: string;
  actions?: ReactNode;
  children: ReactNode;
}) => {
  const { websiteId, website } = useWebsite();
  const { period } = useReportPeriod();

  return (
    <ContentPage
      icon={IconChartBar}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        name ? { label: 'Reports', to: websitePath(websiteId, 'reports') } : { label: 'Reports' },
        ...(name ? [{ label: name }] : []),
      ]}
      actions={
        <>
          {actions}
          <PeriodPicker state={period} />
        </>
      }
    >
      {children}
    </ContentPage>
  );
};

/**
 * A report page drawn from the website's report over the period. Every page asks for the same
 * report, so moving between them shows it at once.
 */
const WebsiteReport = ({
  name,
  children,
}: {
  name?: string;
  children: (data: Reports, websiteId: string) => ReactNode;
}) => {
  const t = useT();
  const { websiteId, website } = useWebsite();
  const { period, input } = useReportPeriod();

  const { data } = useQuery(orpc.reports.get.queryOptions({ input: { websiteId, ...input } }));

  return (
    <ReportPage
      name={name}
      actions={
        data && (
          <ExportButton
            data={data}
            fileName={`${website?.name ?? 'website'} ${t('Reports')} ${period.period}`}
          />
        )
      }
    >
      {data ? (
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          <ViewsSince since={data.viewsSince} />
          {children(data, websiteId)}
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center">
          <Spinner />
        </div>
      )}
    </ReportPage>
  );
};

/** What goes live or leaves this week, and what waits on someone, whatever the period. */
const WaitingCards = ({ websiteId }: { websiteId: string }) => {
  const { period } = useReportPeriod();

  const { data } = useQuery(
    orpc.overview.get.queryOptions({ input: { websiteId, ...period.range } }),
  );

  return data ? (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <ComingUp websiteId={websiteId} upcoming={data.upcoming} />
      <NeedsAttention websiteId={websiteId} attention={data.attention} />
    </div>
  ) : null;
};

/**
 * `reports`: for members who see everyone's posts (editors, admins and owners), the newsroom over
 * the period against the one before: its figures, posts written and going live, views, statuses,
 * and what comes up or waits.
 */
export const ReportsPage = () => (
  <WebsiteReport>
    {(data, websiteId) => (
      <>
        <SummaryStats websiteId={websiteId} data={data} />
        <ActivityCards websiteId={websiteId} data={data} />
        <WaitingCards websiteId={websiteId} />
      </>
    )}
  </WebsiteReport>
);

/** `reports/posts`: the most read posts, when posts go live, and each category's posts and views. */
export const ReportPostsPage = () => (
  <WebsiteReport name="Posts">
    {(data, websiteId) => (
      <>
        <TopPostsCard websiteId={websiteId} posts={data.topPosts} />
        <TimingCards data={data} />
      </>
    )}
  </WebsiteReport>
);

/** `reports/writers`: each writer's figures; a writer opens their own report. */
export const ReportWritersPage = () => (
  <WebsiteReport name="Writers">
    {(data, websiteId) => <WritersCard websiteId={websiteId} writers={data.writers} />}
  </WebsiteReport>
);

/** `reports/health`: the published posts missing something, and the drafts left untouched. */
export const ReportHealthPage = () => (
  <WebsiteReport name="Content health">
    {(data, websiteId) => (
      <HealthCard
        websiteId={websiteId}
        health={data.health}
        staleDrafts={data.summary.staleDrafts}
      />
    )}
  </WebsiteReport>
);

/** `reports/audit`: everything members and jobs did to posts in the period, newest first. */
export const ReportAuditPage = () => {
  const { websiteId } = useWebsite();
  const { input } = useReportPeriod();

  return (
    <ReportPage name="Audit log">
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <AuditLogCard websiteId={websiteId} range={input} />
      </div>
    </ReportPage>
  );
};
