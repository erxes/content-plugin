import { contactQueries, contactSearchQueries } from '@erxes/core-contract/client';
import { IconChartBar, IconFileSpreadsheet } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, companyTitle, ContactLink, Spinner, Table, useFormat } from 'erxes-ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ContentPage } from '~/components/ContentPage.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useErrorToast } from '~/lib/errors.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { CardEmpty, DashboardCard } from '@/overview/DashboardCard.tsx';
import { PeriodPicker, usePeriod } from '@/overview/PeriodPicker.tsx';
import { BannersOff } from './BannersOff.tsx';
import { clickRate } from './BannersPage.tsx';
import { type BannerReport, bannerSheets, byAdvertiser } from './bannerSheets.ts';

/** The figures' cells, right aligned: views, clicks and the click rate. */
const Figures = ({ impressions, clicks }: { impressions: number; clicks: number }) => {
  const format = useFormat();

  return (
    <>
      <Table.Cell className="text-right">
        <span className="tabular-nums">{format.number(impressions)}</span>
      </Table.Cell>
      <Table.Cell className="text-right">
        <span className="tabular-nums">{format.number(clicks)}</span>
      </Table.Cell>
      <Table.Cell className="text-right">
        <span className="tabular-nums">{clickRate(clicks, impressions)}</span>
      </Table.Cell>
    </>
  );
};

const ReportTable = ({ first, children }: { first: string; children: ReactNode }) => {
  const t = useT();

  return (
    <Table>
      <Table.Header>
        <Table.Row>
          <Table.Head className="min-w-40">{t(first)}</Table.Head>
          {['Views', 'Clicks', 'Click rate'].map((label) => (
            <Table.Head key={label} className="w-24 text-right">
              {t(label)}
            </Table.Head>
          ))}
        </Table.Row>
      </Table.Header>
      <Table.Body>{children}</Table.Body>
    </Table>
  );
};

const Advertiser = ({ id }: { id: string | null }) => {
  const t = useT();

  if (!id) return <span className="text-muted-foreground">{t('No advertiser')}</span>;

  return <ContactLink contentType="core:company" contentId={id} contacts={contactQueries} />;
};

/** Downloads the report as an Excel file, advertisers and placements by name. */
const ExportButton = ({ data, fileName }: { data: BannerReport; fileName: string }) => {
  const t = useT();
  const onError = useErrorToast();
  const websiteId = useWebsite().websiteId;
  const ids = [...new Set(data.banners.flatMap((row) => row.advertiserId ?? []))];

  const companies = useQuery({
    ...contactSearchQueries.companies({ ids }),
    enabled: ids.length > 0,
  }).data?.data;

  const placements =
    useQuery(orpc.bannerPlacements.list.queryOptions({ input: { websiteId } })).data ?? [];

  const download = useMutation({
    mutationFn: async () => {
      const { default: writeXlsxFile } = await import('write-excel-file/browser');
      const company = new Map(companies?.map((row) => [row.id, companyTitle(row)]));
      const placement = new Map(placements.map((row) => [row.id, row.name]));

      await writeXlsxFile(
        bannerSheets(data, {
          t,
          advertiserName: (id) => (id ? (company.get(id) ?? id) : t('No advertiser')),
          placementNames: (list) => list.flatMap((id) => placement.get(id) ?? []).join(', '),
        }),
      ).toFile(`${fileName}.xlsx`);
    },
    onError,
  });

  return (
    <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate()}>
      <IconFileSpreadsheet />
      {t('Export to Excel')}
    </Button>
  );
};

const ReportCards = ({ websiteId, data }: { websiteId: string; data: BannerReport }) => {
  const t = useT();

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <DashboardCard title={t('Banners')}>
        {data.banners.length ? (
          <ReportTable first="Banner">
            {data.banners.map((row) => (
              <Table.Row key={row.id}>
                <Table.Cell>
                  <div className="flex min-w-0 items-center gap-2">
                    <Link
                      className="truncate hover:underline"
                      to={websitePath(websiteId, `banners/detail/${row.id}`)}
                    >
                      {row.name}
                    </Link>
                    <StatusBadge status={row.status} />
                  </div>
                </Table.Cell>
                <Figures impressions={row.impressions} clicks={row.clicks} />
              </Table.Row>
            ))}
          </ReportTable>
        ) : (
          <CardEmpty>{t('No banners yet.')}</CardEmpty>
        )}
      </DashboardCard>
      <DashboardCard title={t('Advertisers')}>
        {data.banners.length ? (
          <ReportTable first="Advertiser">
            {byAdvertiser(data.banners).map((row) => (
              <Table.Row key={row.advertiserId ?? 'none'}>
                <Table.Cell>
                  <Advertiser id={row.advertiserId} />
                </Table.Cell>
                <Figures impressions={row.impressions} clicks={row.clicks} />
              </Table.Row>
            ))}
          </ReportTable>
        ) : (
          <CardEmpty>{t('No banners yet.')}</CardEmpty>
        )}
      </DashboardCard>
    </div>
  );
};

/** `banners/report`: each banner's and advertiser's views and clicks over the period. */
export const BannerReportPage = () => {
  const t = useT();
  const { websiteId, website } = useWebsite();
  const period = usePeriod();

  const { data } = useQuery({
    ...orpc.bannerReports.get.queryOptions({ input: { websiteId, ...period.range } }),
    enabled: website?.bannersEnabled === true,
  });

  return (
    <ContentPage
      icon={IconChartBar}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Banners', to: websitePath(websiteId, 'banners') },
        { label: 'Report' },
      ]}
      actions={
        <>
          {data && (
            <ExportButton
              data={data}
              fileName={`${website?.name ?? 'website'} ${t('Banners')} ${period.period}`}
            />
          )}
          <PeriodPicker state={period} />
        </>
      }
    >
      <BannersOff website={website}>
        {data ? (
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
            <ReportCards websiteId={websiteId} data={data} />
          </div>
        ) : (
          <div className="flex flex-1 items-center justify-center">
            <Spinner />
          </div>
        )}
      </BannersOff>
    </ContentPage>
  );
};
