import { IconChartBar } from '@tabler/icons-react';
import { memberQueries } from '@erxes/core-contract/client';
import { useQuery } from '@tanstack/react-query';
import { MemberLink, memberName, Spinner, useMembersById } from 'erxes-ui';
import { useParams } from 'react-router-dom';
import { ContentPage } from '~/components/ContentPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { ExportButton, ExportTitle } from './ExportButton.tsx';
import { PeriodPicker } from './PeriodPicker.tsx';
import { SharedCards, useReportPeriod, ViewsSince } from './SharedCards.tsx';
import { WriterStats } from './SummaryStats.tsx';
import { TopPostsCard } from './TopPostsCard.tsx';
import { writerWorkbook } from './workbooks.ts';
import { HistoryCard, OpenDraftsCard, QualityCard } from './WriterCards.tsx';

/**
 * `reports/writers/:authorId`: one member's output, views, quality and history over the period,
 * against the range before and what the website's writers average. Members see their own;
 * those who see everyone's posts open anyone's from the leaderboard.
 */
export const WriterReportPage = () => {
  const { authorId = '' } = useParams();
  const { websiteId, website } = useWebsite();
  const { can } = useAccess();
  const { period, input } = useReportPeriod();
  const t = useT();
  const member = useMembersById([authorId], memberQueries).get(authorId);

  const { data } = useQuery(
    orpc.reports.writers.get.queryOptions({ input: { websiteId, authorId, ...input } }),
  );

  const title = [
    website?.name ?? 'website',
    t('Writer report'),
    member ? memberName(member) : authorId,
  ].join(' - ');

  return (
    <ExportTitle value={title}>
      <ContentPage
        icon={IconChartBar}
        crumbs={[
          { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
          ...(can('reports.view')
            ? [
                { label: 'Reports', to: websitePath(websiteId, 'reports') },
                { label: 'Writers', to: websitePath(websiteId, 'reports/writers') },
              ]
            : []),
          { label: 'Writer report' },
        ]}
        actions={
          <>
            {data && <ExportButton title={title} workbook={() => writerWorkbook(data)} />}
            <PeriodPicker state={period} />
          </>
        }
      >
        {data ? (
          <div className="relative flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
            <div className="flex items-center gap-2">
              <MemberLink memberId={authorId} members={memberQueries} />
            </div>
            <ViewsSince since={data.viewsSince} />
            <WriterStats websiteId={websiteId} authorId={authorId} data={data} />
            <SharedCards
              websiteId={websiteId}
              data={data}
              authorId={authorId}
              desk={data.deskPublished}
            />
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <QualityCard quality={data.quality} />
              <OpenDraftsCard websiteId={websiteId} drafts={data.openDrafts} />
            </div>
            <TopPostsCard websiteId={websiteId} posts={data.topPosts} showAuthor={false} />
            <HistoryCard websiteId={websiteId} history={data.history} />
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-center">
            <Spinner />
          </div>
        )}
      </ContentPage>
    </ExportTitle>
  );
};
