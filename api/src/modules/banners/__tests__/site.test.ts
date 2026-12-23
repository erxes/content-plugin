import type * as Sdk from '@erxes/plugin-sdk';
import { z } from 'zod';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import type * as CoreModule from '#/core.ts';
import { createApp } from '#/server.ts';
import { clientAs, newOrg, portalTokenOf } from '#/test/clients.ts';

vi.mock('#/core.ts', async (importOriginal) => {
  const { portalsStandIn } = await import('#/test/portals.ts');

  return {
    ...(await importOriginal<typeof CoreModule>()),
    core: { forOrg: () => ({ portals: portalsStandIn }) },
  };
});

vi.mock('@erxes/plugin-sdk', async (importOriginal) =>
  (await import('#/test/portals.ts')).sdkStandIn(await importOriginal<typeof Sdk>()),
);

let base = '';
let server: ReturnType<ReturnType<typeof createApp>['listen']>;

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server = createApp().listen(0, '127.0.0.1', () => resolve());
  });

  const address = server.address();

  if (!address || typeof address === 'string') throw new Error('not listening on a port');

  base = `http://127.0.0.1:${address.port}`;
});

afterAll(() => {
  server.close();
});

const Served = z.object({
  placement: z.object({ code: z.string(), rotation: z.string() }),
  banners: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      clickUrl: z.string(),
      image: z.object({ publicUrl: z.string() }).nullable(),
    }),
  ),
});

const IMAGE = { url: '/core/v1/files/banner-1/download', name: 'top.png', type: 'image/png' };
const LINK = 'https://shop.example.com/sale';
const DAY = 24 * 60 * 60 * 1000;

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId);
  const site = await admin.websites.create({ name: 'News', kind: 'news', bannersEnabled: true });
  const token = await portalTokenOf(orgId, site.id);

  const top = await admin.bannerPlacements.create({
    websiteId: site.id,
    code: 'home-top',
    name: 'Top',
    rotation: 'all',
  });

  const sports = await admin.categories.create({ websiteId: site.id, name: 'Sports' });

  const banner = (name: string, fields: Record<string, unknown> = {}) =>
    admin.banners.create({
      websiteId: site.id,
      name,
      status: 'active',
      image: IMAGE,
      link: LINK,
      placementIds: [top.id],
      ...fields,
    });

  /** The banners the site gets for `home-top` with these query parameters. */
  const served = async (query = '') => {
    const response = await fetch(`${base}/portal/v1/banners?placement=home-top${query}`, {
      headers: { 'x-portal-token': token },
    });

    return {
      status: response.status,
      body: response.ok ? Served.parse(await response.json()) : null,
    };
  };

  const names = async (query = '') =>
    (await served(query)).body?.banners
      .map((item) => item.name)
      .toSorted((a, b) => a.localeCompare(b));

  return { admin, site, token, top, sports, banner, served, names };
};

/** Follows a banner's click link the way a browser does, without going on to the advertiser. */
const click = (clickUrl: string) =>
  fetch(`${base}${new URL(clickUrl).pathname}`, { redirect: 'manual' });

describe("a website's banners", () => {
  it('serve the live ones that match the page', async () => {
    const { sports, banner, names } = await setup();

    await banner('Everywhere');
    await banner('Sports only', { categoryIds: [sports.id] });
    await banner('Phones only', { devices: ['mobile'] });
    await banner('Paused', { status: 'paused' });
    await banner('Ended', {
      startsAt: new Date(Date.now() - 2 * DAY),
      endsAt: new Date(Date.now() - DAY),
    });
    await banner('Later', { startsAt: new Date(Date.now() + DAY) });
    await banner('Mongolian', { languages: ['mn'] });

    expect(await names()).toEqual(['Everywhere', 'Phones only']);
    expect(await names('&device=desktop')).toEqual(['Everywhere']);
    expect(await names(`&category=${sports.id}&device=mobile`)).toEqual([
      'Everywhere',
      'Phones only',
      'Sports only',
    ]);
  });

  it('pick one by weight where the placement shows one', async () => {
    const { admin, top, banner, served } = await setup();

    await admin.bannerPlacements.update({ id: top.id, rotation: 'random' });
    await banner('A');
    await banner('B', { weight: 3 });

    const picks = await Promise.all(Array.from({ length: 5 }, () => served()));

    for (const pick of picks) expect(pick.body?.banners).toHaveLength(1);
  });

  it('count views and clicks, and send clicks on to the link', async () => {
    const { admin, site, token, banner, served } = await setup();
    const shown = await banner('Sale');
    const paused = await banner('Paused', { status: 'paused' });

    const [item] = (await served()).body?.banners ?? [];

    expect(item?.image?.publicUrl).toContain('/public/files/');

    const viewed = await fetch(`${base}/portal/v1/banners/views`, {
      method: 'POST',
      headers: { 'x-portal-token': token, 'content-type': 'application/json' },
      body: JSON.stringify({ ids: [shown.id, shown.id, paused.id] }),
    });

    expect(await viewed.json()).toEqual({ counted: 1 });

    const followed = await click(item?.clickUrl ?? '');

    expect(followed.status).toBe(302);
    expect(followed.headers.get('location')).toBe(LINK);

    const report = await admin.bannerReports.get({ websiteId: site.id });
    const listed = await admin.banners.list({ websiteId: site.id });

    expect(report.banners.find((row) => row.id === shown.id)).toMatchObject({
      impressions: 1,
      clicks: 1,
    });
    expect(report.days).toEqual([expect.objectContaining({ impressions: 1, clicks: 1 })]);
    expect(listed.banners.find((row) => row.id === shown.id)).toMatchObject({
      impressions: 1,
      clicks: 1,
    });
  });

  it('stop at once when the website turns banners off', async () => {
    const { admin, site, banner, served } = await setup();

    await banner('Sale');

    const [item] = (await served()).body?.banners ?? [];

    await admin.websites.update({ id: site.id, bannersEnabled: false });

    expect((await served()).status).toBe(403);
    expect((await click(item?.clickUrl ?? '')).status).toBe(404);
  });
});
