import type * as Sdk from '@erxes/plugin-sdk';
import { describe, expect, it, vi } from 'vite-plus/test';
import type * as CoreModule from '#/core.ts';
import { clientAs } from '#/test/clients.ts';
import { portalApi, siteOnPortal } from '#/test/portal-api.ts';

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

const call = portalApi();

describe('redirects', () => {
  it('sends an old address to the new one on the website API', async () => {
    const { admin, site, token } = await siteOnPortal();

    const redirect = await admin.redirects.create({
      websiteId: site.id,
      fromPath: 'https://old.example.com/2019/news/?p=12#top',
      toUrl: '/news',
    });

    expect(redirect).toMatchObject({ fromPath: '/2019/news?p=12', toUrl: '/news' });
    await expect(
      call(token, `/redirects?path=${encodeURIComponent('/2019/news/?p=12')}`),
    ).resolves.toMatchObject({ body: [{ fromPath: '/2019/news?p=12', toUrl: '/news' }] });
    await expect(call(token, '/redirects?path=/other')).resolves.toMatchObject({ body: [] });

    await admin.redirects.remove({ id: redirect.id });
    await expect(call(token, '/redirects')).resolves.toMatchObject({ body: [] });
  });

  it('takes a visitor one step, never round in circles', async () => {
    const { admin, site } = await siteOnPortal();

    const add = (fromPath: string, toUrl: string) =>
      admin.redirects.create({ websiteId: site.id, fromPath, toUrl });

    await add('/a', '/b');
    // What opened /b now opens /c.
    await add('/b', '/c');

    const { redirects } = await admin.redirects.list({ websiteId: site.id, search: '/a' });

    expect(redirects).toMatchObject([{ fromPath: '/a', toUrl: '/c' }]);
    await expect(add('/c', '/a')).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(add('/d', '/d/')).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(add('/a', '/e')).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(add('/x', 'javascript:alert(1)')).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(add('/x', '//evil.example.com')).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('changes only for a member who manages the website', async () => {
    const { orgId, admin, site } = await siteOnPortal();

    const redirect = await admin.redirects.create({
      websiteId: site.id,
      fromPath: '/a',
      toUrl: '/b',
    });

    const writer = clientAs(orgId, { userId: 'bob', permissions: ['content.post.view'] });

    await expect(admin.redirects.update({ id: redirect.id, toUrl: '/c' })).resolves.toMatchObject({
      toUrl: '/c',
    });
    await expect(writer.redirects.update({ id: redirect.id, toUrl: '/d' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });
});
