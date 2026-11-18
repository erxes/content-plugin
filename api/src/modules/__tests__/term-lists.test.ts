import { describe, expect, it } from 'vite-plus/test';
import { clientAs, newOrg } from '#/test/clients.ts';

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin' });
  const site = await admin.websites.create({ name: 'News' });

  return { orgId, admin, site };
};

describe('tag and page lists', () => {
  it('read the tags and pages a form has picked, by id', async () => {
    const { admin, site } = await setup();
    const sport = await admin.tags.create({ websiteId: site.id, name: 'Sport' });

    await admin.tags.create({ websiteId: site.id, name: 'Art' });

    const jobs = await admin.pages.create({ websiteId: site.id, name: 'Jobs' });

    await admin.pages.create({ websiteId: site.id, name: 'About' });

    await expect(admin.tags.list({ websiteId: site.id, ids: [sport.id] })).resolves.toMatchObject({
      tags: [{ name: 'Sport' }],
      totalCount: 1,
    });
    await expect(admin.pages.list({ websiteId: site.id, ids: [jobs.id] })).resolves.toMatchObject({
      pages: [{ name: 'Jobs' }],
      totalCount: 1,
    });
  });

  it('refuse a page under itself, however deep', async () => {
    const { admin, site } = await setup();
    const top = await admin.pages.create({ websiteId: site.id, name: 'Top' });

    const middle = await admin.pages.create({
      websiteId: site.id,
      name: 'Middle',
      parentId: top.id,
    });

    const bottom = await admin.pages.create({
      websiteId: site.id,
      name: 'Bottom',
      parentId: middle.id,
    });

    await expect(admin.pages.update({ id: top.id, parentId: bottom.id })).rejects.toMatchObject({
      status: 400,
      message: 'A page cannot sit under itself',
    });
    await expect(admin.pages.update({ id: bottom.id, parentId: top.id })).resolves.toMatchObject({
      parentId: top.id,
    });
  });
});
