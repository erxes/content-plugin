import { IconChartBar } from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Spinner } from 'erxes-ui';
import type { ReactNode } from 'react';
import { ContentPage } from '~/components/ContentPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useNewsroom, useWebsite, websitePath } from '~/lib/website.ts';
import { client, orpc } from '~/orpc.ts';
import { ComingUp, NeedsAttention } from './AttentionCards.tsx';
import { AuditLogCard } from './AuditLogCard.tsx';
import { ExportButton, ExportTitle } from './ExportButton.tsx';
import { HealthCard } from './HealthCard.tsx';
import { ViewsSince } from './PeriodCard.tsx';
import { PeriodPicker, useReportPeriod } from './PeriodPicker.tsx';
import type { AuditEntry, Reports } from './reportSheets.ts';
import { ActivityCards, TimingCards } from './SharedCards.tsx';
import { SummaryStats } from './SummaryStats.tsx';
import { TopPostsCard } from './TopPostsCard.tsx';
import {
  auditWorkbook,
  healthWorkbook,
  overviewWorkbook,
  postsWorkbook,
  type Workbook,
  writersWorkbook,
} from './workbooks.ts';
import { WritersCard } from './WritersCard.tsx';
import { CompanyReport } from './CompanyReport.tsx';

/** An exported report's title: the website and the page; the export adds the days. */
const useExportTitle = (name = 'Overview') => {
  const t = useT();
  const { website } = useWebsite();

  return [website?.name ?? 'website', t('Reports'), t(name)].join(' - ');
};

/**
 * One of the website's report pages, under Reports in the sidebar: its crumbs, its own actions
 * and the period, which lives in the address and goes along from one page to the next.
 */
const ReportPage = ({
  name,
  actions,
  now = false,
  children,
}: {
  /** English source text; none for the overview. */
  name?: string;
  actions?: ReactNode;
  /** Whether it shows how things are now, whatever the period: then it has no dates to pick. */
  now?: boolean;
  children: ReactNode;
}) => {
  const { websiteId, website } = useWebsite();
  const { period } = useReportPeriod();
  const title = useExportTitle(name);

  return (
    <ExportTitle value={title}>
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
            {!now && <PeriodPicker state={period} />}
          </>
        }
      >
        {children}
      </ContentPage>
    </ExportTitle>
  );
};

/**
 * A report page drawn from the website's report over the period. Every page asks for the same
 * report, so moving between them shows it at once.
 */
const WebsiteReport = ({
  name,
  now = false,
  workbook,
  children,
}: {
  name?: string;
  now?: boolean;
  /** What the page exports: what it shows, as sheets. */
  workbook: (data: Reports, websiteId: string) => Workbook | Promise<Workbook>;
  children: (data: Reports, websiteId: string) => ReactNode;
}) => {
  const { websiteId } = useWebsite();
  const { input } = useReportPeriod();
  const title = useExportTitle(name);

  const { data } = useQuery(orpc.reports.get.queryOptions({ input: { websiteId, ...input } }));

  return (
    <ReportPage
      name={name}
      now={now}
      actions={data && <ExportButton title={title} workbook={() => workbook(data, websiteId)} />}
    >
      {data ? (
        <div className="relative flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          {!now && <ViewsSince since={data.viewsSince} />}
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

/** The most events an export of the audit log holds; a busy year has more. */
const AUDIT_EXPORT_LIMIT = 10_000;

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
export const ReportsPage = () => {
  const queryClient = useQueryClient();
  const { period } = useReportPeriod();

  // A company's website: the figures that matter, without the newsroom's workflow.
  if (!useNewsroom()) {
    return (
      <WebsiteReport workbook={postsWorkbook}>
        {(data, websiteId) => <CompanyReport websiteId={websiteId} data={data} />}
      </WebsiteReport>
    );
  }

  return (
    <WebsiteReport
      workbook={async (data, websiteId) =>
        overviewWorkbook(
          data,
          await queryClient.query(
            orpc.overview.get.queryOptions({ input: { websiteId, ...period.range } }),
          ),
        )
      }
    >
      {(data, websiteId) => (
        <>
          <SummaryStats source={{ websiteId }} data={data} />
          <ActivityCards source={{ websiteId }} statuses={data.statuses} />
          <WaitingCards websiteId={websiteId} />
        </>
      )}
    </WebsiteReport>
  );
};

/** `reports/posts`: the most read posts, when posts go live, and each category's posts and views. */
export const ReportPostsPage = () => (
  <WebsiteReport name="Posts" workbook={postsWorkbook}>
    {(_data, websiteId) => (
      <>
        <TopPostsCard source={{ websiteId }} />
        <TimingCards source={{ websiteId }} />
      </>
    )}
  </WebsiteReport>
);

/** `reports/writers`: each writer's figures; a writer opens their own report. */
export const ReportWritersPage = () => (
  <WebsiteReport name="Writers" workbook={writersWorkbook}>
    {(data, websiteId) => <WritersCard websiteId={websiteId} writers={data.writers} />}
  </WebsiteReport>
);

/** `reports/health`: the published posts missing something, and the drafts left untouched. */
export const ReportHealthPage = () => (
  <WebsiteReport name="Content health" now workbook={healthWorkbook}>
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
  const title = useExportTitle('Audit log');

  /** Every event of the period, a page of 200 at a time, up to `AUDIT_EXPORT_LIMIT`. */
  const everyEvent = async () => {
    const entries: AuditEntry[] = [];
    let totalCount = 0;

    for (let page = 1; entries.length < AUDIT_EXPORT_LIMIT; page += 1) {
      // Each page waits on the one before, to know when the log ends.
      const result = await client.reports.audit.list({ websiteId, ...input, page, perPage: 200 });

      entries.push(...result.items);
      totalCount = result.totalCount;

      if (!result.items.length || entries.length >= totalCount) break;
    }

    return auditWorkbook(entries, { more: totalCount - entries.length });
  };

  return (
    <ReportPage name="Audit log" actions={<ExportButton title={title} workbook={everyEvent} />}>
      <div className="relative flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <AuditLogCard websiteId={websiteId} range={input} />
      </div>
    </ReportPage>
  );
};
