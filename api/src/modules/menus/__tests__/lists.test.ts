import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vite-plus/test';
import { withOrg } from '#/db/client.ts';
import { translations } from '#/db/schema/translations.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId);
  const site = await admin.websites.create({ name: 'Blog', languages: ['en', 'mn'] });

  return { orgId, admin, site };
};

describe('menus of a website', () => {
  it('takes entries only in a menu made first, which the list counts', async () => {
    const { admin, site } = await setup();

    await expect(
      admin.menus.create({ websiteId: site.id, kind: 'footer-links', label: 'Privacy' }),
    ).rejects.toMatchObject({ status: 400 });

    const footer = await admin.menuLists.create({ websiteId: site.id, name: 'Footer links' });

    expect(footer).toMatchObject({ code: 'footer-links', entries: 0 });

    await admin.menus.create({ websiteId: site.id, kind: 'footer-links', label: 'Privacy' });
    await admin.menus.create({ websiteId: site.id, kind: 'footer-links', label: 'Terms' });

    // A new website starts with a main menu.
    await expect(admin.menuLists.list({ websiteId: site.id })).resolves.toMatchObject([
      { name: 'Main', code: 'main', entries: 0 },
      { name: 'Footer links', entries: 2 },
    ]);
    await expect(
      admin.menuLists.create({ websiteId: site.id, name: 'Again', code: 'main' }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('moves its entries to a new code, as websites then ask for them', async () => {
    const { admin, site } = await setup();
    const [menu] = await admin.menuLists.list({ websiteId: site.id });

    await admin.menus.create({ websiteId: site.id, kind: 'main', label: 'Home' });
    await admin.menuLists.update({ id: menu?.id ?? '', name: 'Header', code: 'header' });

    await expect(admin.menus.list({ websiteId: site.id, kind: 'header' })).resolves.toMatchObject([
      { label: 'Home', kind: 'header' },
    ]);
    await expect(admin.menus.list({ websiteId: site.id, kind: 'main' })).resolves.toEqual([]);
  });

  it('deletes its entries and their translations with it', async () => {
    const { orgId, admin, site } = await setup();
    const menu = await admin.menuLists.create({ websiteId: site.id, name: 'Footer' });

    const entry = await admin.menus.create({
      websiteId: site.id,
      kind: 'footer',
      label: 'Privacy',
      translations: [{ language: 'mn', title: 'Нууцлал' }],
    });

    await admin.menuLists.remove({ id: menu.id });

    await expect(admin.menuLists.list({ websiteId: site.id })).resolves.toMatchObject([
      { code: 'main' },
    ]);
    await expect(admin.menus.list({ websiteId: site.id })).resolves.toEqual([]);
    await expect(
      withOrg(orgId, (tx) =>
        tx.select().from(translations).where(eq(translations.objectId, entry.id)),
      ),
    ).resolves.toEqual([]);
  });
});
