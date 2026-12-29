import type * as Sdk from '@erxes/plugin-sdk';
import { sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type * as CoreModule from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { indexFiles } from '#/modules/files/index-job.ts';
import { clientAs, jobsOf, newOrg } from '#/test/clients.ts';

/** Core's files: what `files.list` answers, by id. */
const stored = vi.hoisted(() => new Map<string, { actorId: string; contentType: string }>());

vi.mock('#/core.ts', async (importOriginal) => {
  const { portalsStandIn } = await import('#/test/portals.ts');

  return {
    ...(await importOriginal<typeof CoreModule>()),
    core: {
      forOrg: () => ({
        portals: portalsStandIn,
        files: {
          list: async ({ ids }: { ids: string }) => ({
            data: ids.split(',').flatMap((id) => {
              const file = stored.get(id);

              return file
                ? [
                    {
                      id,
                      name: `${id}.jpg`,
                      contentType: file.contentType,
                      size: 2_000_000,
                      status: 'ready',
                      actorType: 'user',
                      actorId: file.actorId,
                      createdAt: '2026-05-01T00:00:00.000Z',
                      url: `/core/v1/files/${id}/download`,
                    },
                  ]
                : [];
            }),
          }),
        },
      }),
    },
  };
});

vi.mock('@erxes/plugin-sdk', async (importOriginal) =>
  (await import('#/test/portals.ts')).sdkStandIn(await importOriginal<typeof Sdk>()),
);

const store = (id: string, actorId = 'ann', contentType = 'image/jpeg') => {
  stored.set(id, { actorId, contentType });

  return { url: `/core/v1/files/${id}/download`, name: `${id}.jpg`, type: contentType };
};

const setup = async () => {
  const orgId = newOrg();
  const ann = clientAs(orgId, { userId: 'ann' });

  const bob = clientAs(orgId, {
    userId: 'bob',
    permissions: ['content.post.view', 'content.post.submit', 'content.language.all'],
  });

  const site = await ann.websites.create({ name: 'News', languages: ['en', 'mn'] });

  return { orgId, ann, bob, site };
};

const namesOf = (files: { name: string }[]) => files.map((file) => file.name).toSorted();

beforeEach(() => stored.clear());

describe('media library', () => {
  it('takes only files the member uploaded, once each', async () => {
    const { ann, site } = await setup();

    store('one');
    store('two', 'bob');

    const input = { websiteId: site.id, fileIds: ['one', 'two', 'gone'] };

    await expect(ann.files.add(input)).resolves.toMatchObject([
      { fileId: 'one', kind: 'image', size: 2_000_000, uploadedBy: 'ann' },
    ]);
    await expect(ann.files.add(input)).resolves.toEqual([]);
  });

  it('finds files by words, kind and folder', async () => {
    const { ann, site } = await setup();
    const websiteId = site.id;

    store('one');
    store('two', 'ann', 'application/pdf');
    store('three', 'ann', 'video/mp4');

    const [one] = await ann.files.add({ websiteId, fileIds: ['one'] });
    await ann.files.add({ websiteId, fileIds: ['two', 'three'] });
    const folder = await ann.fileFolders.create({ websiteId, name: 'Naadam' });

    if (!one) throw new Error('not added');

    await ann.files.update({ id: one.id, alt: 'Wrestlers at dawn', credit: 'B. Bold' });
    await ann.files.move({ ids: [one.id], folderId: folder.id });

    const found = async (narrow: Omit<Parameters<typeof ann.files.list>[0], 'websiteId'>) =>
      namesOf((await ann.files.list({ websiteId, ...narrow })).files);

    await expect(found({})).resolves.toEqual(['one.jpg', 'three.jpg', 'two.jpg']);
    await expect(found({ search: 'wrestlers' })).resolves.toEqual(['one.jpg']);
    await expect(found({ search: 'bold' })).resolves.toEqual(['one.jpg']);
    await expect(found({ kinds: ['document', 'video'] })).resolves.toEqual([
      'three.jpg',
      'two.jpg',
    ]);
    await expect(found({ folderId: folder.id })).resolves.toEqual(['one.jpg']);
    await expect(ann.fileFolders.list({ websiteId })).resolves.toMatchObject([{ fileCount: 1 }]);

    // A folder deleted leaves its files in the library.
    await ann.fileFolders.remove({ id: folder.id });
    await expect(found({})).resolves.toHaveLength(3);
  });

  it('lets a member change only their own files unless they manage the library', async () => {
    const { ann, bob, site } = await setup();
    const websiteId = site.id;

    store('hers');
    store('his', 'bob');

    const [hers] = await ann.files.add({ websiteId, fileIds: ['hers'] });
    const [his] = await bob.files.add({ websiteId, fileIds: ['his'] });

    if (!hers || !his) throw new Error('not added');

    await expect(bob.files.update({ id: his.id, alt: 'Mine' })).resolves.toMatchObject({
      alt: 'Mine',
    });
    await expect(bob.files.update({ id: hers.id, alt: 'No' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(bob.files.remove({ ids: [hers.id] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(bob.fileFolders.create({ websiteId, name: 'A' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(ann.files.update({ id: his.id, alt: 'Edited' })).resolves.toMatchObject({
      alt: 'Edited',
    });
  });

  it("keeps another organisation's files and folders out of reach", async () => {
    const { ann, site } = await setup();
    const { ann: outsider } = await setup();

    store('one');

    const [one] = await ann.files.add({ websiteId: site.id, fileIds: ['one'] });
    const folder = await ann.fileFolders.create({ websiteId: site.id, name: 'Sport' });

    if (!one) throw new Error('not added');

    const gone = { code: 'NOT_FOUND' };

    await expect(outsider.files.get({ id: one.id })).rejects.toMatchObject(gone);
    await expect(outsider.files.update({ id: one.id, alt: 'x' })).rejects.toMatchObject(gone);
    await expect(outsider.files.uses({ id: one.id })).rejects.toMatchObject(gone);
    await expect(outsider.files.remove({ ids: [one.id] })).rejects.toMatchObject(gone);
    await expect(outsider.fileFolders.remove({ id: folder.id })).rejects.toMatchObject(gone);
  });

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
});

describe('where a file is used', () => {
  it('follows posts, translations, pages and settings as they are saved', async () => {
    const { ann, site } = await setup();
    const websiteId = site.id;
    const photo = store('photo');

    const [file] = await ann.files.add({ websiteId, fileIds: ['photo'] });

    if (!file) throw new Error('not added');

    const used = async () =>
      (await ann.files.uses({ id: file.id })).uses
        .map((use) => `${use.objectType} ${use.objectName}`)
        .toSorted();

    await expect(used()).resolves.toEqual([]);

    const post = await ann.posts.create({ websiteId, title: 'Naadam', thumbnail: photo });

    await ann.pages.create({
      websiteId,
      name: 'About',
      content: `<img src="${photo.url}" alt="Us">`,
    });
    await ann.websites.update({ id: websiteId, siteLogo: photo });
    await expect(used()).resolves.toEqual(['page About', 'post Naadam', 'website News']);

    // Off the post, but still in its Mongolian text.
    await ann.translations.upsert({
      objectType: 'post',
      objectId: post.id,
      language: 'mn',
      title: 'Наадам',
      content: `<img src="${photo.url}">`,
    });
    await ann.posts.update({ id: post.id, thumbnail: null });
    await expect(used()).resolves.toEqual(['page About', 'post Naadam', 'website News']);

    await ann.websites.update({ id: websiteId, siteLogo: null });
    await expect(used()).resolves.toEqual(['page About', 'post Naadam']);
  });

  it('counts, without naming, what the member may not see', async () => {
    const { ann, bob, site } = await setup();
    const photo = store('photo');

    const [file] = await ann.files.add({ websiteId: site.id, fileIds: ['photo'] });

    if (!file) throw new Error('not added');

    await ann.posts.create({ websiteId: site.id, title: 'Secret', thumbnail: photo });
    await expect(bob.files.uses({ id: file.id })).resolves.toEqual({ uses: [], totalCount: 1 });
  });

  it('refuses to delete a file in use until told to', async () => {
    const { orgId, ann, site } = await setup();
    const websiteId = site.id;
    const photo = store('photo');

    store('spare');

    const added = await ann.files.add({ websiteId, fileIds: ['photo', 'spare'] });
    const ids = added.map((file) => file.id);

    await ann.posts.create({ websiteId, title: 'Naadam', thumbnail: photo });

    const notUsed = JSON.stringify({
      match: 'all',
      rules: [{ path: 'subject.used', op: 'eq', value: false }],
    });

    await expect(ann.files.list({ websiteId, filter: notUsed })).resolves.toMatchObject({
      files: [{ fileId: 'spare' }],
      totalCount: 1,
    });
    await expect(ann.files.usage({ ids })).resolves.toEqual({ inUse: 1 });
    await expect(ann.files.remove({ ids })).rejects.toMatchObject({ code: 'CONFLICT' });

    const { fileIds } = await ann.files.remove({ ids, evenUsed: true });

    expect(fileIds.toSorted()).toEqual(['photo', 'spare']);

    // The job leaves it out, though it had yet to look at the post.
    await indexFiles(orgId);
    await expect(ann.files.list({ websiteId })).resolves.toMatchObject({ totalCount: 0 });
  });
});

describe('the files job', () => {
  it('adds what content uses, leaving out a PDF’s page images and files core lost', async () => {
    const { orgId, ann, site } = await setup();
    const websiteId = site.id;
    const pdf = store('report', 'ann', 'application/pdf');

    await ann.posts.create({
      websiteId,
      title: 'Report',
      images: [store('old'), { ...store('lost') }],
      pdfAttachment: { pdf, pages: [store('page1'), store('page2')] },
    });
    stored.delete('lost');

    await indexFiles(orgId);

    const { files } = await ann.files.list({ websiteId });

    expect(files.map((file) => file.fileId).toSorted()).toEqual(['old', 'report']);
    expect(files[0]?.createdAt).toEqual(new Date('2026-05-01T00:00:00.000Z'));

    // Taken out of the library, a file still in a post stays out.
    await ann.files.remove({ ids: files.map((file) => file.id), evenUsed: true });
    await indexFiles(orgId);
    await expect(ann.files.list({ websiteId })).resolves.toMatchObject({ totalCount: 0 });
  });

  it('reads content saved before the library in batches, and carries on in another run', async () => {
    const { orgId, ann, site } = await setup();
    const websiteId = site.id;
    const photo = store('early');

    await ann.posts.create({ websiteId, title: 'Early', thumbnail: photo });

    // As the migration leaves a website that was there before: nothing read yet.
    await withOrg(orgId, async (tx) => {
      await tx.execute(sql`delete from content_file_uses`);
      await tx.execute(sql`insert into content_file_scans (org_id, website_id, source)
        select ${orgId}, ${websiteId}, s from unnest(array['websites', 'posts', 'translations']) s`);
    });

    await indexFiles(orgId);
    await expect(ann.files.list({ websiteId })).resolves.toMatchObject({
      files: [{ fileId: 'early' }],
    });
    // Everything fitted in one run, so it queued no other.
    expect((await jobsOf(orgId)).filter((job) => job.name === 'files.index')).toEqual([]);
  });
});
