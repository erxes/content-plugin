import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { ALL_PERMISSIONS, clientAs, eventsOf, newOrg } from '#/test/clients.ts';

const setup = async () => {
  const orgId = newOrg();
  const owner = clientAs(orgId, { userId: 'owner', role: 'owner' });
  const site = await owner.websites.create({ name: 'Hotel', languages: ['en'] });

  return { orgId, owner, site };
};

/** A page from 3.x on the website. Ids are unique across organisations, so each gets its own. */
const oldPage = (websiteId: string) =>
  ({
    id: crypto.randomUUID(),
    websiteId,
    name: 'About us',
    slug: 'about',
    status: 'published',
    createdAt: '2020-05-06T07:08:09.000Z',
    updatedAt: '2023-01-01T00:00:00.000Z',
  }) as const;

describe('pages.import', () => {
  it('keeps the id, dates and slug, and sends nothing', async () => {
    const { orgId, owner, site } = await setup();
    const events = (await eventsOf(orgId)).length;
    const old = oldPage(site.id);

    const page = await owner.pages.import({ ...old, createdBy: 'm-1' });

    expect(page).toMatchObject({
      id: old.id,
      created: true,
      slug: 'about',
      status: 'published',
      createdBy: 'm-1',
    });
    expect(page.createdAt.toISOString()).toBe(old.createdAt);
    expect(page.updatedAt.toISOString()).toBe(old.updatedAt);
    expect(await eventsOf(orgId)).toHaveLength(events);
  });

  it('returns the first copy when the same page comes again, changing nothing', async () => {
    const { owner, site } = await setup();
    const old = oldPage(site.id);
    const first = await owner.pages.import(old);
    const again = await owner.pages.import({ ...old, name: 'Changed' });

    expect(again).toEqual({ ...first, created: false });
  });

  it('refuses a slug another page on the website has, rather than changing it', async () => {
    const { owner, site } = await setup();

    await owner.pages.create({ websiteId: site.id, name: 'About', slug: 'about' });

    await expect(owner.pages.import(oldPage(site.id))).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'Another page on this website has this slug',
    });
  });

  it('is refused to anyone without the import permission, even with every other one', async () => {
    const { orgId, site } = await setup();

    const editor = clientAs(orgId, {
      permissions: ALL_PERMISSIONS.filter((action) => action !== PERMISSIONS.import),
    });

    await expect(editor.pages.import(oldPage(site.id))).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });
});
