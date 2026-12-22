import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

const P = PERMISSIONS;

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin', role: 'owner' });

  const writer = clientAs(orgId, {
    userId: 'writer',
    permissions: [P.view, P.submit, P.allLanguages],
  });

  return { admin, writer };
};

describe('website types', () => {
  it('makes a company website by default, without the review step or banners', async () => {
    const { admin, writer } = await setup();
    const site = await admin.websites.create({ name: 'Company', bannersEnabled: true });

    expect(site.kind).toBe('site');

    const draft = await writer.posts.create({
      websiteId: site.id,
      title: 'Draft',
      status: 'draft',
    });

    await expect(writer.reviews.request({ id: draft.id })).rejects.toMatchObject({
      status: 400,
      message: 'The review step is for news websites',
    });
    await expect(admin.banners.list({ websiteId: site.id })).rejects.toMatchObject({
      status: 403,
      message: 'Banners are off for this website',
    });
  });

  it('gives a news website the review step and banners, and switching back keeps what it has', async () => {
    const { admin, writer } = await setup();
    const site = await admin.websites.create({ name: 'News', kind: 'news', bannersEnabled: true });

    const draft = await writer.posts.create({
      websiteId: site.id,
      title: 'Draft',
      status: 'draft',
    });

    await expect(writer.reviews.request({ id: draft.id })).resolves.toMatchObject({
      stage: 'sent',
    });

    const banner = await admin.banners.create({ websiteId: site.id, name: 'Spring sale' });

    // A company's website again: its banners hide, a sent draft can still be taken back.
    await admin.websites.update({ id: site.id, kind: 'site' });

    await expect(admin.banners.list({ websiteId: site.id })).rejects.toMatchObject({ status: 403 });
    await expect(writer.reviews.withdraw({ id: draft.id })).resolves.toMatchObject({
      stage: 'unpublished',
    });

    await admin.websites.update({ id: site.id, kind: 'news' });

    expect((await admin.banners.list({ websiteId: site.id })).banners).toEqual([
      expect.objectContaining({ id: banner.id }),
    ]);
  });
});
