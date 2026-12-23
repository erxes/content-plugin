import type * as Sdk from '@erxes/plugin-sdk';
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
    server = createApp().listen(0, () => resolve());
  });

  const address = server.address();

  if (!address || typeof address === 'string') throw new Error('not listening on a port');

  base = `http://127.0.0.1:${address.port}/portal/v1`;
});

afterAll(() => {
  server.close();
});

const read = async (token: string, path: string): Promise<unknown> =>
  (await fetch(`${base}${path}`, { headers: { 'x-portal-token': token } })).json();

describe('custom fields on the website API', () => {
  it('gives a date and time field its ISO timestamp, beside a date field’s day', async () => {
    const orgId = newOrg();
    const admin = clientAs(orgId);
    const site = await admin.websites.create({ name: 'Events' });
    const token = await portalTokenOf(orgId, site.id);

    const type = await admin.postTypes.create({
      websiteId: site.id,
      code: 'event',
      label: 'Event',
      pluralLabel: 'Events',
    });

    const group = await admin.fieldGroups.create({
      websiteId: site.id,
      label: 'Event',
      code: 'event',
      postTypeIds: [type.id],
      fields: [
        { label: 'Starts at', code: 'starts_at', type: 'datetime' },
        { label: 'Day', code: 'day', type: 'date' },
      ],
    });

    const [startsAt, day] = group.fields;

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Concert',
      type: 'event',
      status: 'published',
      customFieldsData: [
        { field: startsAt?.id ?? '', value: '2026-12-31T14:30:00.000Z' },
        { field: day?.id ?? '', value: '2026-12-31' },
      ],
    });

    await expect(read(token, '/field-groups?postType=event')).resolves.toMatchObject([
      {
        code: 'event',
        fields: [
          { code: 'starts_at', type: 'datetime' },
          { code: 'day', type: 'date' },
        ],
      },
    ]);
    await expect(read(token, `/posts/${post.id}?by=id`)).resolves.toMatchObject({
      customFieldsMap: { event: { starts_at: '2026-12-31T14:30:00.000Z', day: '2026-12-31' } },
    });
  });
});
