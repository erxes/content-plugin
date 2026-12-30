import type * as Sdk from '@erxes/plugin-sdk';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type * as CoreModule from '#/core.ts';
import { clientAs } from '#/test/clients.ts';
import { namesOf, setup, WRITER } from '#/test/library.ts';
import { store, stored } from '#/test/stored-files.ts';

vi.mock('#/core.ts', async (importOriginal) =>
  (await import('#/test/stored-files.ts')).coreWithFiles(() => importOriginal<typeof CoreModule>()),
);

vi.mock('@erxes/plugin-sdk', async (importOriginal) =>
  (await import('#/test/portals.ts')).sdkStandIn(await importOriginal<typeof Sdk>()),
);

beforeEach(() => stored.clear());

describe('media library folders', () => {
  it('keeps folders on their own website, each name once', async () => {
    const { ann, site } = await setup();
    const other = await ann.websites.create({ name: 'Other', languages: ['en'] });

    store('one');

    const [one] = await ann.files.add({ websiteId: site.id, fileIds: ['one'] });
    const folder = await ann.fileFolders.create({ websiteId: other.id, name: 'Sport' });

    if (!one) throw new Error('not added');

    await expect(ann.files.move({ ids: [one.id], folderId: folder.id })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    await expect(
      ann.fileFolders.create({ websiteId: other.id, name: 'sport' }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('puts folders in folders, never in themselves, and moves what is in a deleted one up', async () => {
    const { ann, site } = await setup();
    const websiteId = site.id;

    store('one');

    const sport = await ann.fileFolders.create({ websiteId, name: 'Sport' });
    const year = await ann.fileFolders.create({ websiteId, name: '2026', parentId: sport.id });
    // Named as the folder it is two levels under.
    const deep = await ann.fileFolders.create({ websiteId, name: 'Sport', parentId: year.id });
    const [one] = await ann.files.add({ websiteId, fileIds: ['one'], folderId: year.id });

    if (!one) throw new Error('not added');

    await expect(
      ann.fileFolders.create({ websiteId, name: '2026', parentId: sport.id }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(ann.fileFolders.update({ id: sport.id, parentId: deep.id })).rejects.toMatchObject(
      { code: 'BAD_REQUEST' },
    );

    await ann.fileFolders.update({ id: year.id, name: 'Archive' });
    await ann.fileFolders.remove({ id: year.id });
    await expect(ann.fileFolders.get({ id: deep.id })).resolves.toMatchObject({
      parentId: sport.id,
    });
    await expect(ann.files.get({ id: one.id })).resolves.toMatchObject({ folderId: sport.id });

    // Nothing at the top is named Sport once the folder itself is gone.
    await ann.fileFolders.remove({ id: sport.id });
    await expect(ann.fileFolders.list({ websiteId })).resolves.toMatchObject([
      { id: deep.id, parentId: null, name: 'Sport' },
    ]);
    await expect(ann.files.get({ id: one.id })).resolves.toMatchObject({ folderId: null });
  });

  it('shows a member without the right only their own files and the shared ones', async () => {
    const { orgId, ann, site } = await setup();
    const cyn = clientAs(orgId, { userId: 'cyn', permissions: WRITER });
    const websiteId = site.id;

    store('secret');
    store('logo');
    store('mine', 'cyn');

    const brand = await ann.fileFolders.create({ websiteId, name: 'Brand' });
    const logos = await ann.fileFolders.create({ websiteId, name: 'Logos', parentId: brand.id });
    const [secret] = await ann.files.add({ websiteId, fileIds: ['secret'] });
    const [logo] = await ann.files.add({ websiteId, fileIds: ['logo'], folderId: logos.id });

    if (!secret || !logo) throw new Error('not added');

    await cyn.files.add({ websiteId, fileIds: ['mine'] });

    const seen = async () => {
      const { files, totalCount } = await cyn.files.list({ websiteId });

      expect(totalCount).toBe(files.length);

      return namesOf(files);
    };

    const counted = async () =>
      (await cyn.fileFolders.list({ websiteId })).map((folder) => folder.fileCount);

    await expect(seen()).resolves.toEqual(['mine.jpg']);
    await expect(counted()).resolves.toEqual([0, 0]);

    for (const file of [secret, logo]) {
      const gone = { code: 'NOT_FOUND' };

      await expect(cyn.files.get({ id: file.id })).rejects.toMatchObject(gone);
      await expect(cyn.files.uses({ id: file.id })).rejects.toMatchObject(gone);
      await expect(cyn.files.update({ id: file.id, alt: 'x' })).rejects.toMatchObject(gone);
      await expect(cyn.files.remove({ ids: [file.id] })).rejects.toMatchObject(gone);
    }

    // Shared, a folder shows what is in the folders under it too; to see and use, not to change.
    await ann.fileFolders.update({ id: brand.id, shared: true });
    await expect(seen()).resolves.toEqual(['logo.jpg', 'mine.jpg']);
    await expect(counted()).resolves.toEqual([0, 1]);
    await expect(cyn.files.update({ id: logo.id, alt: 'x' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });

    // Whoever manages the library sees all of it.
    const manager = clientAs(orgId, { permissions: [...WRITER, 'content.file.manage'] });

    await expect(manager.files.list({ websiteId })).resolves.toMatchObject({ totalCount: 3 });
  });
});
