import { IconChartBar } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Spinner, useFormat } from 'erxes-ui';
import { ContentPage } from '~/components/ContentPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { PeriodPicker, usePeriod } from '@/overview/PeriodPicker.tsx';
import { ExportButton } from './ExportButton.tsx';
import { CategoriesCard, HealthCard, WritersCard } from './ReportCards.tsx';

/**
 * `reports`: for members who see everyone's posts (editors, admins and owners), each writer's
 * and each category's posts and views over the period, and the published posts missing
 * something. The period lives in the address, as on the overview.
 */
export const ReportsPage = () => {
  const t = useT();
  const format = useFormat();
  const { websiteId, website } = useWebsite();
  const period = usePeriod();

  const { data } = useQuery(
    orpc.reports.get.queryOptions({ input: { websiteId, ...period.range } }),
  );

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
          {data.viewsSince && (
            <p className="text-sm text-muted-foreground">
              {t('Views counted from {{date}}', {
                date: format.date(`${data.viewsSince}T12:00:00`),
              })}
            </p>
          )}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <WritersCard websiteId={websiteId} writers={data.writers} />
            <CategoriesCard categories={data.categories} />
          </div>
          <HealthCard websiteId={websiteId} health={data.health} />
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center">
          <Spinner />
        </div>
      )}
    </ContentPage>
  );
};
