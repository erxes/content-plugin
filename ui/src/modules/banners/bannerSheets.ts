import type writeXlsxFile from 'write-excel-file/browser';
import type { Outputs } from '~/lib/types.ts';

type Sheets = Parameters<typeof writeXlsxFile>[0];

export type BannerReport = Outputs['bannerReports']['get'];

export type ReportRow = BannerReport['banners'][number];

/** Clicks per views as a share, for a percent cell; 0 before the first view. */
const rateOf = (clicks: number, impressions: number) => (impressions ? clicks / impressions : 0);

const header = (labels: string[]) =>
  labels.map((value) => ({ value, fontWeight: 'bold' as const }));

interface SheetText {
  t: (text: string) => string;
  /** The advertiser's name, as the page shows it. */
  advertiserName: (id: string | null) => string;
  placementNames: (ids: string[]) => string;
}

/** Each advertiser's banners added up, most viewed first. */
export const byAdvertiser = (rows: ReportRow[]) => {
  const sums = new Map<string | null, { impressions: number; clicks: number; banners: number }>();

  for (const row of rows) {
    const sum = sums.get(row.advertiserId) ?? { impressions: 0, clicks: 0, banners: 0 };

    sums.set(row.advertiserId, {
      impressions: sum.impressions + row.impressions,
      clicks: sum.clicks + row.clicks,
      banners: sum.banners + 1,
    });
  }

  return [...sums.entries()]
    .map(([advertiserId, sum]) => ({ advertiserId, ...sum }))
    .toSorted((a, b) => b.impressions - a.impressions);
};

/** The report as an Excel workbook: banners, advertisers and days, headers frozen. */
export const bannerSheets = (
  data: BannerReport,
  { t, advertiserName, placementNames }: SheetText,
): Sheets => [
  {
    sheet: t('Banners'),
    stickyRowsCount: 1,
    columns: [
      { width: 32 },
      { width: 24 },
      { width: 28 },
      { width: 12 },
      { width: 12 },
      { width: 12 },
      { width: 12 },
    ],
    data: [
      header([
        t('Banner'),
        t('Advertiser'),
        t('Placements'),
        t('Status'),
        t('Views'),
        t('Clicks'),
        t('Click rate'),
      ]),
      ...data.banners.map((row) => [
        { value: row.name },
        { value: advertiserName(row.advertiserId) },
        { value: placementNames(row.placementIds) },
        { value: t(row.status) },
        { value: row.impressions },
        { value: row.clicks },
        { value: rateOf(row.clicks, row.impressions), format: '0.0%' },
      ]),
    ],
  },
  {
    sheet: t('Advertisers'),
    stickyRowsCount: 1,
    columns: [{ width: 32 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }],
    data: [
      header([t('Advertiser'), t('Banners'), t('Views'), t('Clicks'), t('Click rate')]),
      ...byAdvertiser(data.banners).map((row) => [
        { value: advertiserName(row.advertiserId) },
        { value: row.banners },
        { value: row.impressions },
        { value: row.clicks },
        { value: rateOf(row.clicks, row.impressions), format: '0.0%' },
      ]),
    ],
  },
  {
    sheet: t('Days'),
    stickyRowsCount: 1,
    columns: [{ width: 14 }, { width: 12 }, { width: 12 }, { width: 12 }],
    data: [
      header([t('Day'), t('Views'), t('Clicks'), t('Click rate')]),
      ...data.days.map((row) => [
        { value: row.day },
        { value: row.impressions },
        { value: row.clicks },
        { value: rateOf(row.clicks, row.impressions), format: '0.0%' },
      ]),
    ],
  },
];
