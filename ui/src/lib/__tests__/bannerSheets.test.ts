import { describe, expect, it } from 'vite-plus/test';
import { type BannerReport, bannerSheets, byAdvertiser } from '@/banners/bannerSheets.ts';

const banner = (
  id: string,
  advertiserId: string | null,
  impressions: number,
  clicks: number,
): BannerReport['banners'][number] => ({
  id,
  name: `Banner ${id}`,
  advertiserId,
  status: 'active',
  placementIds: ['top'],
  startsAt: null,
  endsAt: null,
  impressions,
  clicks,
});

const data: BannerReport = {
  banners: [banner('a', 'acme', 100, 5), banner('b', 'acme', 300, 3), banner('c', null, 50, 0)],
  days: [{ day: '2026-12-10', impressions: 450, clicks: 8 }],
};

describe('the banner report workbook', () => {
  it("adds up each advertiser's banners, most viewed first", () => {
    expect(byAdvertiser(data.banners)).toEqual([
      { advertiserId: 'acme', impressions: 400, clicks: 8, banners: 2 },
      { advertiserId: null, impressions: 50, clicks: 0, banners: 1 },
    ]);
  });

  it('has a sheet of banners, advertisers and days, with names and click rates', () => {
    const [banners, advertisers, days] = bannerSheets(data, {
      t: (text) => text,
      advertiserName: (id) => (id === 'acme' ? 'Acme LLC' : 'No advertiser'),
      placementNames: () => 'Home top',
    });

    expect(banners?.sheet).toBe('Banners');
    expect(banners?.data[1]).toEqual([
      { value: 'Banner a' },
      { value: 'Acme LLC' },
      { value: 'Home top' },
      { value: 'active' },
      { value: 100 },
      { value: 5 },
      { value: 0.05, format: '0.0%' },
    ]);
    expect(advertisers?.data[2]?.[0]).toEqual({ value: 'No advertiser' });
    expect(advertisers?.data[2]?.[4]).toEqual({ value: 0, format: '0.0%' });
    expect(days?.data[1]?.[0]).toEqual({ value: '2026-12-10' });
  });
});
