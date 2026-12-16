import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS as P } from '#/core.ts';
import { clientAs, eventsOf, newOrg } from '#/test/clients.ts';

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin' });
  const site = await admin.websites.create({ name: 'Shop', languages: ['en'] });
  const about = await admin.pages.create({ websiteId: site.id, name: 'About' });
  const team = await admin.pages.create({ websiteId: site.id, name: 'Team' });
  const jobs = await admin.pages.create({ websiteId: site.id, name: 'Jobs' });

  const pagesOf = async () =>
    new Map(
      (await admin.pages.list({ websiteId: site.id })).pages.map((page) => [page.name, page]),
    );

  return { orgId, admin, site, about, team, jobs, pagesOf };
};

describe('pages.updateMany and pages.removeMany', () => {
  it('publishes the pages and moves them under another, recording each change', async () => {
    const { orgId, admin, about, team, jobs, pagesOf } = await setup();

    await admin.pages.updateMany({ ids: [team.id, jobs.id], status: 'published' });
    await admin.pages.updateMany({ ids: [team.id, jobs.id], parentId: about.id });

    const pages = await pagesOf();

    expect(pages.get('Team')).toMatchObject({ status: 'published', parentId: about.id });
    expect(pages.get('Jobs')).toMatchObject({ status: 'published', parentId: about.id });
    expect(pages.get('About')).toMatchObject({ status: 'draft', parentId: null });

    await admin.pages.updateMany({ ids: [jobs.id], parentId: null });

    expect((await pagesOf()).get('Jobs')).toMatchObject({ parentId: null });

    const changed = (await eventsOf(orgId))
      .filter((event) => event.type === 'content.page.changed')
      .map((event) => event.entityId);

    expect(changed).toEqual(expect.arrayContaining([team.id, jobs.id]));
  });

  it('refuses a page under itself or under one below it, and an empty change', async () => {
    const { admin, about, team } = await setup();

    await admin.pages.updateMany({ ids: [team.id], parentId: about.id });

    await expect(
      admin.pages.updateMany({ ids: [about.id, team.id], parentId: about.id }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      admin.pages.updateMany({ ids: [about.id], parentId: team.id }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(admin.pages.updateMany({ ids: [about.id] })).rejects.toMatchObject({
      status: 400,
    });
  });

  it('moves the pages to the Trash, freeing the ones under them', async () => {
    const { admin, site, about, team, jobs, pagesOf } = await setup();

    await admin.pages.updateMany({ ids: [team.id], parentId: about.id });

    await expect(admin.pages.removeMany({ ids: [about.id, jobs.id] })).resolves.toEqual({
      deletedCount: 2,
    });

    const pages = await pagesOf();

    expect([...pages.keys()]).toEqual(['Team']);
    expect(pages.get('Team')).toMatchObject({ parentId: null });

    const trash = await admin.trash.list({ websiteId: site.id, kind: 'page' });

    expect(trash.items.map((item) => item.name).toSorted()).toEqual(['About', 'Jobs']);
  });

  it("needs website.manage, and sees no other organisation's pages", async () => {
    const { orgId, about } = await setup();
    const writer = clientAs(orgId, { permissions: [P.view, P.publish, P.edit, P.allLanguages] });
    const ids = [about.id];

    await expect(writer.pages.updateMany({ ids, status: 'published' })).rejects.toMatchObject({
      status: 403,
    });
    await expect(writer.pages.removeMany({ ids })).rejects.toMatchObject({ status: 403 });
    await expect(clientAs(newOrg()).pages.removeMany({ ids })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('refuses pages another member is editing', async () => {
    const { orgId, about } = await setup();

    await clientAs(orgId, { userId: 'bob' }).locks.lock({ objectType: 'page', objectId: about.id });

    await expect(
      clientAs(orgId, { userId: 'ann' }).pages.updateMany({ ids: [about.id], status: 'published' }),
    ).rejects.toMatchObject({ status: 409 });
  });
});
