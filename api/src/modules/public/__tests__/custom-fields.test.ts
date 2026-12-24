import type * as Sdk from '@erxes/plugin-sdk';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import type * as CoreModule from '#/core.ts';
import { config } from '#/config.ts';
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
    // On the address the test calls, so no other process on that port answers.
    server = createApp().listen(0, '127.0.0.1', () => resolve());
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

const image = (id: string) => ({
  url: `/core/v1/files/${id}/download`,
  name: `${id}.webp`,
  type: 'image/webp',
});

describe('custom fields on the website API', () => {
  it('gives each date, date range, phone and gallery value, the gallery’s files with their public address', async () => {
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
      rules: [[{ param: 'postType', operator: 'is', value: type.id }]],
      fields: [
        { label: 'Starts at', code: 'starts_at', type: 'datetime' },
        { label: 'Day', code: 'day', type: 'date' },
        { label: 'Runs', code: 'runs', type: 'daterange' },
        { label: 'Box office', code: 'box_office', type: 'phone' },
        { label: 'Photos', code: 'photos', type: 'gallery' },
      ],
    });

    const [startsAt, day, runs, boxOffice, photos] = group.fields;

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Concert',
      type: 'event',
      status: 'published',
      customFieldsData: [
        { field: startsAt?.id ?? '', value: '2026-12-31T14:30:00.000Z' },
        { field: day?.id ?? '', value: '2026-12-31' },
        { field: runs?.id ?? '', value: { from: '2026-12-29', to: '2027-01-02' } },
        { field: boxOffice?.id ?? '', value: '+97699112233' },
        { field: photos?.id ?? '', value: [image('fileB'), image('fileA')] },
      ],
    });

    await expect(read(token, '/field-groups?postType=event')).resolves.toMatchObject([
      {
        code: 'event',
        fields: [
          { code: 'starts_at', type: 'datetime' },
          { code: 'day', type: 'date' },
          { code: 'runs', type: 'daterange' },
          { code: 'box_office', type: 'phone' },
          { code: 'photos', type: 'gallery' },
        ],
      },
    ]);
    const body = await read(token, `/posts/${post.id}?by=id`);

    expect(body).toMatchObject({
      customFieldsMap: {
        event: {
          starts_at: '2026-12-31T14:30:00.000Z',
          day: '2026-12-31',
          runs: { from: '2026-12-29', to: '2027-01-02' },
          box_office: '+97699112233',
          photos: [image('fileB'), image('fileA')],
        },
      },
    });

    const shown = z
      .object({
        customFieldsMap: z.object({
          event: z.object({ photos: z.array(z.object({ publicUrl: z.string() })) }),
        }),
      })
      .parse(body);

    expect(
      shown.customFieldsMap.event.photos.map((photo) => new URL(photo.publicUrl).pathname),
    ).toEqual([`/public/files/${orgId}/fileB`, `/public/files/${orgId}/fileA`]);
  });

  it('leaves the body, custom fields and files out of a summary list, and only of that', async () => {
    const orgId = newOrg();
    const admin = clientAs(orgId);
    const site = await admin.websites.create({ name: 'News', languages: ['en', 'mn'] });
    const token = await portalTokenOf(orgId, site.id);

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Roads',
      excerpt: 'Repairs start',
      content: '<p>The whole article</p>',
      status: 'published',
      thumbnail: image('cover'),
      images: [image('photo')],
      attachments: [image('report')],
      translations: [{ language: 'mn', title: 'Зам', content: '<p>Бүтэн нийтлэл</p>' }],
    });

    await fetch(`${base}/posts/${post.id}/views`, {
      method: 'POST',
      headers: { 'x-portal-token': token },
    });

    const List = z.array(z.record(z.string(), z.unknown()));

    const listed = async (query: string) =>
      z.object({ posts: List }).parse(await read(token, `/posts${query}`)).posts;

    const [full] = await listed('');
    const [off] = await listed('?summary=false');
    const [summary] = await listed('?summary=true');
    const [translated] = await listed('?summary=true&language=mn');
    const [viewed] = List.parse(await read(token, '/posts/most-viewed?summary=true'));

    expect(full).toMatchObject({
      content: '<p>The whole article</p>',
      customFieldsData: [],
      customFieldsMap: {},
      images: [{ name: 'photo.webp' }],
      attachments: [{ name: 'report.webp' }],
    });
    expect(off).toEqual(full);
    expect(translated).toMatchObject({ title: 'Зам', excerpt: 'Repairs start', translated: true });
    expect(viewed).toMatchObject({ id: post.id, recentViewCount: 1 });

    for (const each of [summary, translated, viewed]) {
      expect(each).toMatchObject({
        excerpt: 'Repairs start',
        seoDescription: 'Repairs start',
      });
      expect(each).toHaveProperty(
        'thumbnail.publicUrl',
        `${config.publicUrl}/public/files/${orgId}/cover`,
      );

      for (const heavy of [
        'content',
        'customFieldsData',
        'customFieldsMap',
        'images',
        'documents',
        'attachments',
        'pdfAttachment',
      ]) {
        expect(each).not.toHaveProperty(heavy);
      }
    }
  });
});
