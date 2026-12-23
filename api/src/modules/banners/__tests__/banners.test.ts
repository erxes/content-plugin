import { setTimeout } from 'node:timers/promises';
import { describe, expect, it } from 'vite-plus/test';
import { JOBS, PERMISSIONS as P } from '#/core.ts';
import { settleSchedule } from '#/modules/posts/schedule.ts';
import { clientAs, eventsOf, jobsOf, newOrg } from '#/test/clients.ts';

const IMAGE = { url: '/core/v1/files/banner-1/download', name: 'top.png', type: 'image/png' };

/** A website with banners on, a placement and a category. */
const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId);
  const site = await admin.websites.create({ name: 'News', kind: 'news', bannersEnabled: true });

  const top = await admin.bannerPlacements.create({
    websiteId: site.id,
    code: 'home-top',
    name: 'Top',
  });

  const sports = await admin.categories.create({ websiteId: site.id, name: 'Sports' });

  return { orgId, admin, site, top, sports };
};

describe('banners', () => {
  it('stay hidden until the website turns them on', async () => {
    const orgId = newOrg();
    const admin = clientAs(orgId);
    const site = await admin.websites.create({ name: 'News', kind: 'news' });

    await expect(admin.banners.list({ websiteId: site.id })).rejects.toMatchObject({
      status: 403,
      message: 'Banners are off for this website',
    });
    await expect(
      admin.bannerPlacements.create({ websiteId: site.id, code: 'top', name: 'Top' }),
    ).rejects.toMatchObject({ status: 403 });

    await admin.websites.update({ id: site.id, bannersEnabled: true });

    expect(await admin.banners.list({ websiteId: site.id })).toEqual({
      banners: [],
      totalCount: 0,
    });
  });

  it('are for members who manage banners, in their own organisation', async () => {
    const { orgId, site } = await setup();
    const writer = clientAs(orgId, { permissions: [P.view, P.publish, P.edit] });
    const adTeam = clientAs(orgId, { permissions: [P.view, P.banners] });
    const outsider = clientAs(newOrg());

    await expect(writer.banners.list({ websiteId: site.id })).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      adTeam.banners.create({ websiteId: site.id, name: 'Spring sale' }),
    ).resolves.toMatchObject({ name: 'Spring sale', status: 'draft' });
    await expect(outsider.banners.list({ websiteId: site.id })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('refuse what would not show right', async () => {
    const { admin, site, top } = await setup();

    const other = await admin.websites.create({
      name: 'Other',
      kind: 'news',
      bannersEnabled: true,
    });

    const otherTop = await admin.bannerPlacements.create({
      websiteId: other.id,
      code: 'top',
      name: 'Top',
    });

    await expect(
      admin.banners.create({ websiteId: site.id, name: 'No image', status: 'active' }),
    ).rejects.toMatchObject({ status: 400, message: 'Add an image before you turn it on' });
    await expect(
      admin.banners.create({ websiteId: site.id, name: 'Code', kind: 'html', status: 'active' }),
    ).rejects.toMatchObject({ status: 400, message: 'Add the HTML before you turn it on' });
    await expect(
      admin.banners.create({ websiteId: site.id, name: 'Elsewhere', placementIds: [otherTop.id] }),
    ).rejects.toMatchObject({ status: 400, message: 'A placement is not on this website' });
    await expect(
      admin.banners.create({
        websiteId: site.id,
        name: 'Backwards',
        startsAt: new Date('2027-02-01'),
        endsAt: new Date('2027-01-01'),
      }),
    ).rejects.toMatchObject({ status: 400, message: 'The banner ends before it starts' });
    await expect(
      admin.banners.create({ websiteId: site.id, name: 'Bad link', link: 'javascript:alert(1)' }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      admin.bannerPlacements.create({ websiteId: site.id, code: 'home-top', name: 'Again' }),
    ).rejects.toMatchObject({ status: 409 });

    const draft = await admin.banners.create({
      websiteId: site.id,
      name: 'Later',
      placementIds: [top.id],
    });

    await expect(admin.banners.update({ id: draft.id, status: 'active' })).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      admin.banners.update({ id: draft.id, status: 'active', image: IMAGE }),
    ).resolves.toMatchObject({ status: 'active' });
  });

  it('leave a deleted placement and keep their others', async () => {
    const { admin, site, top } = await setup();

    const side = await admin.bannerPlacements.create({
      websiteId: site.id,
      code: 'side',
      name: 'Side',
    });

    const banner = await admin.banners.create({
      websiteId: site.id,
      name: 'Both',
      placementIds: [top.id, side.id],
    });

    await admin.bannerPlacements.remove({ id: top.id });

    expect((await admin.banners.get({ id: banner.id })).placementIds).toEqual([side.id]);
    expect((await admin.bannerPlacements.list({ websiteId: site.id })).map((p) => p.code)).toEqual([
      'side',
    ]);
  });

  it('filter by status and placement', async () => {
    const { admin, site, top, sports } = await setup();

    await admin.banners.create({ websiteId: site.id, name: 'Draft' });
    await admin.banners.create({
      websiteId: site.id,
      name: 'Live',
      status: 'active',
      image: IMAGE,
      placementIds: [top.id],
      categoryIds: [sports.id],
    });

    const named = async (...rules: object[]) =>
      (
        await admin.banners.list({
          websiteId: site.id,
          filter: JSON.stringify({ match: 'all', rules }),
        })
      ).banners.map((banner) => banner.name);

    expect(await named({ path: 'subject.status', op: 'eq', value: 'active' })).toEqual(['Live']);
    expect(await named({ path: 'subject.placementIds', op: 'in', value: [top.id] })).toEqual([
      'Live',
    ]);
    expect((await admin.banners.list({ websiteId: site.id, search: 'dra' })).totalCount).toBe(1);
  });

  it('publish their start and end once, when the dates pass with no edit', async () => {
    const { orgId, admin, site } = await setup();
    const startsAt = new Date(Date.now() + 1000);
    const endsAt = new Date(Date.now() + 2000);

    const banner = await admin.banners.create({
      websiteId: site.id,
      name: 'Flash sale',
      status: 'active',
      image: IMAGE,
      startsAt,
      endsAt,
    });

    expect((await jobsOf(orgId)).map((job) => [job.name, job.runAt])).toEqual([
      [JOBS.settleSchedule, startsAt.toISOString()],
      [JOBS.settleSchedule, endsAt.toISOString()],
    ]);

    const announced = async () =>
      (await eventsOf(orgId)).filter(
        (event) => event.payload.action === 'started' || event.payload.action === 'ended',
      );

    await settleSchedule(orgId);
    expect(await announced()).toEqual([]);

    await setTimeout(2200);
    await settleSchedule(orgId);
    await settleSchedule(orgId);

    expect((await announced()).map((event) => [event.summary, event.payload.objectId])).toEqual([
      ['Started showing the banner "Flash sale"', banner.id],
      ['Stopped showing the banner "Flash sale"', banner.id],
    ]);
  });
});
