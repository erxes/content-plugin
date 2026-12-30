import { once } from 'node:events';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type * as Sdk from '@erxes/plugin-sdk';
import { eq, sql } from 'drizzle-orm';
import { unzipSync } from 'fflate';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vite-plus/test';
import type * as CoreModule from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { fileDownloads } from '#/db/schema/files.ts';
import { purgeTrash } from '#/modules/trash/purge.ts';
import { createApp } from '#/server.ts';
import { clientAs } from '#/test/clients.ts';
import { setup, WRITER } from '#/test/library.ts';
import { bucket, store, stored } from '#/test/stored-files.ts';

vi.mock('#/core.ts', async (importOriginal) =>
  (await import('#/test/stored-files.ts')).coreWithFiles(() => importOriginal<typeof CoreModule>()),
);

vi.mock('@erxes/plugin-sdk', async (importOriginal) =>
  (await import('#/test/portals.ts')).sdkStandIn(await importOriginal<typeof Sdk>()),
);

const DOWNLOADER = [...WRITER, 'content.file.download'];

const bytesOf = (id: string) => `the bytes of ${id}`;

/** Writes until the other side stops reading, and then until it leaves. */
const pour = (res: ServerResponse) => {
  while (res.writable && res.write(Buffer.alloc(65_536)));

  res.once('drain', () => pour(res));
};

/** Promises more than it sends, then drops the connection. */
const halve = (res: ServerResponse) => {
  res.writeHead(200, { 'content-length': 1000 }).write('half', () => res.destroy());
};

/** How storage answers for the files that are not simply there. */
const ANSWERS = new Map<string, (res: ServerResponse) => void>([
  ['gone', (res) => res.writeHead(404).end('no such key')],
  ['refused', (res) => res.writeHead(500).end('try later')],
  ['halved', halve],
  ['endless', (res) => pour(res.writeHead(200))],
]);

/** The endless files storage is still sending. */
const sending = new Set<string>();

let base = '';
let app: Server;
let storage: Server;

const listen = async (server: Server) => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  const address = server.address();

  if (!address || typeof address === 'string') throw new Error('not listening on a port');

  return `http://127.0.0.1:${address.port}`;
};

beforeAll(async () => {
  storage = createServer((req, res) => {
    const id = [...stored.keys()].find((key) => req.url === `/${key}`);

    if (!id) {
      res.writeHead(404).end();

      return;
    }

    sending.add(id);
    res.once('close', () => sending.delete(id));

    const answer = ANSWERS.get(id);

    if (answer) answer(res);
    else res.writeHead(200, { 'content-type': 'text/plain' }).end(bytesOf(id));
  });
  bucket.url = await listen(storage);
  app = createServer(createApp());
  base = await listen(app);
});

afterAll(() => {
  app.close();
  storage.close();
});

beforeEach(() => stored.clear());

afterEach(() => vi.useRealTimers());

/** What the browser gets at a link the API gave. */
const follow = (url: string, init?: RequestInit) => {
  const { pathname, search } = new URL(url);

  return fetch(`${base}${pathname}${search}`, init);
};

const statusOf = async (url: string) => (await follow(url, { method: 'HEAD' })).status;

/** A ZIP's files, by path. */
const unzipped = async ({ url }: { url: string }) => {
  const response = await follow(url);

  expect(response.status).toBe(200);

  const files = unzipSync(new Uint8Array(await response.arrayBuffer()));

  return Object.fromEntries(
    Object.entries(files).map(([path, bytes]) => [path, Buffer.from(bytes).toString()]),
  );
};

type Ann = Awaited<ReturnType<typeof setup>>['ann'];

/** Adds a file Ann uploaded, under a name of its own when given one. */
const addFile = async (
  ann: Ann,
  websiteId: string,
  id: string,
  { folderId, name }: { folderId?: string; name?: string } = {},
) => {
  if (!stored.has(id)) store(id);

  const [file] = await ann.files.add({ websiteId, fileIds: [id], folderId });

  if (!file) throw new Error('not added');

  return name ? ann.files.update({ id: file.id, name }) : file;
};

/** Sport › Naadam and Music, with a file in each and one in no folder. */
const library = async () => {
  const made = await setup();
  const { ann, site } = made;
  const websiteId = site.id;
  const sport = await ann.fileFolders.create({ websiteId, name: 'Спорт' });
  const naadam = await ann.fileFolders.create({ websiteId, name: 'Наадам', parentId: sport.id });
  const music = await ann.fileFolders.create({ websiteId, name: 'Music' });

  return {
    ...made,
    websiteId,
    sport,
    naadam,
    top: await addFile(ann, websiteId, 'top'),
    ball: await addFile(ann, websiteId, 'ball', { folderId: sport.id }),
    horse: await addFile(ann, websiteId, 'horse', { folderId: naadam.id, name: 'Морь.jpg' }),
    song: await addFile(ann, websiteId, 'song', { folderId: music.id }),
  };
};

describe('downloading library files as a ZIP', () => {
  it('gives the chosen files, in their folders', async () => {
    const { ann, top, horse } = await library();
    const link = await ann.files.downloadSelected({ ids: [top.id, horse.id] });

    expect(link).toMatchObject({ files: 2, expiresInMinutes: 5 });
    await expect(unzipped(link)).resolves.toEqual({
      'top.jpg': bytesOf('top'),
      'Спорт/Наадам/Морь.jpg': bytesOf('horse'),
    });
  });

  it('gives everything, what a search leaves, or a folder with the folders in it', async () => {
    const { ann, websiteId, sport } = await library();
    const all = await unzipped(await ann.files.downloadAll({ websiteId }));
    const inSport = { websiteId, folderId: sport.id };

    expect(Object.keys(all).toSorted()).toEqual(
      ['Music/song.jpg', 'top.jpg', 'Спорт/Наадам/Морь.jpg', 'Спорт/ball.jpg'].toSorted(),
    );
    await expect(
      unzipped(await ann.files.downloadAll({ websiteId, search: 'song' })),
    ).resolves.toEqual({ 'Music/song.jpg': bytesOf('song') });
    await expect(unzipped(await ann.files.downloadAll(inSport))).resolves.toEqual({
      'Спорт/ball.jpg': bytesOf('ball'),
      'Спорт/Наадам/Морь.jpg': bytesOf('horse'),
    });
    await expect(ann.files.downloadAll({ ...inSport, search: 'song' })).rejects.toMatchObject({
      message: 'There are no files to download',
    });
  });

  it('names the download after its folder, and logs one line for it', async () => {
    const { ann, websiteId, sport, ball, horse } = await library();
    const { url } = await ann.files.downloadAll({ websiteId, folderId: sport.id });
    const response = await follow(url, { method: 'HEAD' });

    expect(response.headers.get('content-disposition')).toContain(
      `filename*=UTF-8''${encodeURIComponent('Спорт.zip')}`,
    );
    expect(response.headers.get('cache-control')).toBe('private, no-store');

    await ann.files.downloadSelected({ ids: [ball.id, horse.id] });

    const { items } = await ann.activity.list({ websiteId, perPage: 2 });

    expect(items).toMatchObject([
      { action: 'downloaded', objectType: 'website', userId: 'ann', details: { files: '2' } },
      { action: 'downloaded', objectType: 'fileFolder', objectName: 'Спорт', userId: 'ann' },
    ]);
  });

  it('makes names safe, and keeps Mongolian ones', async () => {
    const { ann, site } = await setup();
    const websiteId = site.id;
    const odd = await ann.fileFolders.create({ websiteId, name: '..' });

    await addFile(ann, websiteId, 'four', { name: '../../etc/a\u0007b.jpg', folderId: odd.id });
    // Renamed without its extension, and as long as a name can be.
    await addFile(ann, websiteId, 'five', { name: 'Цэнхэр нуур' });
    await addFile(ann, websiteId, 'six', { name: `${'ө'.repeat(490)}.jpg` });

    const files = await unzipped(await ann.files.downloadAll({ websiteId }));

    expect(files).toEqual({
      '_/.._.._etc_a_b.jpg': bytesOf('four'),
      'Цэнхэр нуур.jpg': bytesOf('five'),
      [`${'ө'.repeat(98)}.jpg`]: bytesOf('six'),
    });
  });

  it('keeps every file when names repeat, or differ only in case', async () => {
    const { ann, site } = await setup();
    const websiteId = site.id;

    await ann.fileFolders.create({ websiteId, name: 'Same.jpg' });
    await addFile(ann, websiteId, 'one', { name: 'Same.jpg' });
    await addFile(ann, websiteId, 'two', { name: 'same.jpg' });
    await addFile(ann, websiteId, 'three', { name: 'Same (2).jpg' });

    const files = await unzipped(await ann.files.downloadAll({ websiteId }));

    expect(new Set(Object.keys(files).map((path) => path.toLowerCase())).size).toBe(3);
    expect(Object.values(files).toSorted()).toEqual(['one', 'three', 'two'].map(bytesOf));
  });

  it('leaves out the files storage lost, and names them', async () => {
    const { ann, websiteId, sport } = await library();

    await addFile(ann, websiteId, 'gone', { folderId: sport.id });
    // Core has no such file any more.
    stored.delete('song');

    const files = await unzipped(await ann.files.downloadAll({ websiteId }));

    expect(Object.keys(files)).toHaveLength(4);
    expect(files['missing-files.txt']).toContain('\r\nСпорт/gone.jpg\r\n');
    expect(files['missing-files.txt']).toContain('\r\nMusic/song.jpg\r\n');
  });
});

describe('a ZIP download that must not go through', () => {
  it.each(['refused', 'halved'])('breaks when storage fails: %s', async (id) => {
    const { ann, site } = await setup();

    await addFile(ann, site.id, 'fine');
    await addFile(ann, site.id, id);

    const response = await follow((await ann.files.downloadAll({ websiteId: site.id })).url);

    await expect(response.arrayBuffer()).rejects.toThrow('terminated');
  });

  it('stops reading from storage when the browser cancels', async () => {
    const { ann, site } = await setup();

    await addFile(ann, site.id, 'endless');

    const { url } = await ann.files.downloadAll({ websiteId: site.id });
    const reader = (await follow(url)).body?.getReader();

    await reader?.read();
    expect(sending.has('endless')).toBe(true);
    await reader?.cancel();
    await expect.poll(() => sending.has('endless')).toBe(false);
  });

  it('gives a member only the files they see, and needs a right of its own', async () => {
    const { orgId, ann, websiteId, sport, top } = await library();
    const cyn = clientAs(orgId, { userId: 'cyn', permissions: DOWNLOADER });

    store('mine', 'cyn');
    await cyn.files.add({ websiteId, fileIds: ['mine'] });

    await expect(unzipped(await cyn.files.downloadAll({ websiteId }))).resolves.toEqual({
      'mine.jpg': bytesOf('mine'),
    });
    await expect(cyn.files.downloadSelected({ ids: [top.id] })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });

    await ann.fileFolders.update({ id: sport.id, shared: true });

    const shared = await unzipped(await cyn.files.downloadAll({ websiteId }));

    expect(Object.keys(shared)).toHaveLength(3);

    // Whoever manages the library still needs the right.
    const manager = clientAs(orgId, { permissions: [...WRITER, 'content.file.manage'] });
    const refused = { code: 'FORBIDDEN' };

    await expect(manager.files.downloadAll({ websiteId })).rejects.toMatchObject(refused);
    await expect(manager.files.downloadSelected({ ids: [top.id] })).rejects.toMatchObject(refused);
  });

  it("keeps another organisation's files, folders and websites out of reach", async () => {
    const { websiteId, sport, top } = await library();
    const { ann: outsider, site } = await setup();
    const gone = { code: 'NOT_FOUND' };

    await expect(outsider.files.downloadAll({ websiteId })).rejects.toMatchObject(gone);
    await expect(outsider.files.downloadSelected({ ids: [top.id] })).rejects.toMatchObject(gone);
    await expect(
      outsider.files.downloadAll({ websiteId: site.id, folderId: sport.id }),
    ).rejects.toMatchObject(gone);
  });

  it('refuses more files or bytes than one ZIP holds', async () => {
    const { orgId, ann, site } = await setup();
    const websiteId = site.id;

    const tooMuch = {
      code: 'BAD_REQUEST',
      message:
        'One ZIP holds up to 5,000 files and 5 GB. Choose a folder, or narrow the list with search and filters.',
    };

    store('huge', 'ann', 'video/mp4', 5 * 1024 ** 3);
    await addFile(ann, websiteId, 'small');

    const huge = await addFile(ann, websiteId, 'huge');

    await expect(ann.files.downloadAll({ websiteId })).rejects.toMatchObject(tooMuch);
    await expect(ann.files.downloadSelected({ ids: [huge.id] })).resolves.toMatchObject({
      files: 1,
    });

    await ann.files.remove({ ids: [huge.id] });
    await withOrg(orgId, (tx) =>
      tx.execute(sql`
        insert into content_files (id, org_id, website_id, file_id, url, name, content_type, size)
        select ${orgId} || n, ${orgId}, ${websiteId}, 'many-' || n, '', n || '.txt', 'text/plain', 1
        from generate_series(1, 5000) n`),
    );
    await expect(ann.files.downloadAll({ websiteId })).rejects.toMatchObject(tooMuch);
    await expect(ann.files.downloadAll({ websiteId, search: '.txt' })).resolves.toMatchObject({
      files: 5000,
    });
  });

  it('opens nothing for a link altered, expired or forgotten', async () => {
    const { orgId, ann, websiteId } = await library();
    const { url } = await ann.files.downloadAll({ websiteId });
    const [body = '', signature = ''] = (new URL(url).searchParams.get('token') ?? '').split('.');

    const other = Buffer.from(
      Buffer.from(body, 'base64url').toString().replace(orgId, 'another-org'),
    ).toString('base64url');

    await expect(statusOf(url)).resolves.toBe(200);
    await expect(statusOf(url.replace(body, other))).resolves.toBe(404);
    await expect(statusOf(url.replace(`.${signature}`, ''))).resolves.toBe(404);
    await expect(statusOf(url.replace(/\?.*/u, ''))).resolves.toBe(404);

    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 6 * 60_000 });
    await expect(statusOf(url)).resolves.toBe(404);
    vi.useRealTimers();

    // The daily job forgets a day-old one.
    await purgeTrash(orgId);
    await expect(statusOf(url)).resolves.toBe(200);
    await withOrg(orgId, (tx) =>
      tx
        .update(fileDownloads)
        .set({ createdAt: sql`now() - interval '25 hours'` })
        .where(eq(fileDownloads.websiteId, websiteId)),
    );
    await purgeTrash(orgId);
    await expect(statusOf(url)).resolves.toBe(404);
  });
});
