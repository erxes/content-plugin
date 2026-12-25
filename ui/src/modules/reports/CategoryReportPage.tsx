import { IconChartBar } from '@tabler/icons-react';
import { memberQueries } from '@erxes/core-contract/client';
import { useQuery } from '@tanstack/react-query';
import { MemberLink, Spinner } from 'erxes-ui';
import { useParams } from 'react-router-dom';
import { ContentPage } from '~/components/ContentPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { useNewsroom, useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { WrittenPosts } from './ActivityChart.tsx';
import { CompanyStats } from './CompanyReport.tsx';
import { ExportButton, ExportTitle } from './ExportButton.tsx';
import {
  type CardReport,
  NO_CATEGORY,
  PeriodCard,
  type ReportSource,
  useSourceReport,
  ViewsSince,
} from './PeriodCard.tsx';
import { PeriodPicker, useReportPeriod } from './PeriodPicker.tsx';
import { ActivityCards, TimesCard, ViewsCard } from './SharedCards.tsx';
import { SummaryStats } from './SummaryStats.tsx';
import { TopPostsCard } from './TopPostsCard.tsx';
import { categoryWorkbook, writersWorkbook } from './workbooks.ts';
import { WritersTable } from './WritersCard.tsx';

/** Who wrote, edited and published in the category, as the Writers page shows them. */
const CategoryWriters = ({ source }: { source: ReportSource }) => (
  <PeriodCard
    card="writers"
    title={useT()('Writers')}
    source={source}
    countsViews
    exportAs={({ website }) => website && writersWorkbook(website)}
  >
    {({ website }) =>
      website && <WritersTable websiteId={source.websiteId} writers={website.writers} />
    }
  </PeriodCard>
);

/** Every post written or gone live in the category. */
const CategoryPosts = ({ source, name }: { source: ReportSource; name: string }) => (
  <PeriodCard card="posts" title={useT()('Posts')} source={source}>
    {({ data, input }) => (
      <WrittenPosts source={source} input={input} counts={data.summary} title={name} />
    )}
  </PeriodCard>
);

/** The category's cards; a company's website leaves out the writers and the newsroom's workflow. */
const CategoryCards = ({
  source,
  name,
  data,
}: {
  source: ReportSource;
  name: string;
  data: CardReport['data'];
}) => {
  const newsroom = useNewsroom();
  const everyone = newsroom && !source.authorId;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      {source.authorId && (
        <div className="flex items-center gap-2">
          <MemberLink memberId={source.authorId} members={memberQueries} />
        </div>
      )}
      <ViewsSince since={data.viewsSince} />
      {newsroom ? (
        <SummaryStats source={source} data={data} />
      ) : (
        <CompanyStats source={source} data={data} />
      )}
      {everyone && <CategoryWriters source={source} />}
      {newsroom ? (
        <ActivityCards source={source} statuses={data.statuses} />
      ) : (
        <ViewsCard source={source} />
      )}
      <CategoryPosts source={source} name={name} />
      <TopPostsCard source={source} showAuthor={everyone} />
      {newsroom && <TimesCard source={source} />}
    </div>
  );
};

/** The pages above a category's report: the writer's when it is theirs, else the website's. */
const useCrumbs = ({ websiteId, authorId }: ReportSource) => {
  const { can } = useAccess();
  const newsroom = useNewsroom();
  const to = (path: string) => websitePath(websiteId, path);

  return [
    ...(can('reports.view') ? [{ label: 'Reports', to: to('reports') }] : []),
    ...(authorId ? [{ label: 'Writer report', to: to(`reports/writers/${authorId}`) }] : []),
    ...(newsroom && !authorId ? [{ label: 'Posts', to: to('reports/posts') }] : []),
  ];
};

/**
 * `reports/posts/categories/:categoryId`: one category's posts, views and writers over the
 * period; under `reports/writers/:authorId`, that writer's posts in it.
 */
export const CategoryReportPage = () => {
  const { categoryId = NO_CATEGORY, authorId } = useParams();
  const { websiteId, website } = useWebsite();
  const source = { websiteId, authorId, categoryId };
  const { period, input } = useReportPeriod();
  const t = useT();
  const report = useSourceReport(source, input);

  const category = useQuery({
    ...orpc.categories.get.queryOptions({ input: { id: categoryId } }),
    enabled: categoryId !== NO_CATEGORY,
  });

  const name =
    categoryId === NO_CATEGORY ? t('No category') : (category.data?.category.name ?? t('Category'));

  const title = [website?.name ?? 'website', t('Reports'), name].join(' - ');
  const error = category.error ?? report.error;
  const { data } = report;

  return (
    <ExportTitle value={title}>
      <ContentPage
        icon={IconChartBar}
        crumbs={[
          { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
          ...useCrumbs(source),
          { label: name },
        ]}
        actions={
          <>
            {data && (
              <ExportButton
                title={title}
                workbook={() => categoryWorkbook(data, report.website?.writers)}
              />
            )}
            <PeriodPicker state={period} />
          </>
        }
      >
        {error && (
          <p role="alert" className="p-4 text-sm text-destructive-text">
            {error.message}
          </p>
        )}
        {!error && data && <CategoryCards source={source} name={name} data={data} />}
        {!error && !data && (
          <div className="flex flex-1 items-center justify-center">
            <Spinner />
          </div>
        )}
      </ContentPage>
    </ExportTitle>
  );
};
