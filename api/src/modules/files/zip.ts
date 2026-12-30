import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { ReadableStream } from 'node:stream/web';
import { ORPCError } from '@orpc/server';
import { makeZip } from 'client-zip';
import { eq } from 'drizzle-orm';
import type { RequestHandler } from 'express';
import { core } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { fileDownloads } from '#/db/schema/files.ts';
import type { ZipFile } from '#/db/schema/shapes.ts';
import { logger } from '#/logger.ts';
import { storageUrl } from '#/storage.ts';
import { readDownload } from './downloads.ts';
import { safeName, withExtension, zipPaths } from './zip-names.ts';

/** What storage answers for a file whose bytes are gone. */
const GONE = new Set([404, 410]);

/** The file's bytes from storage, not read yet, and its name in core; null when they are gone. */
const openStored = async (orgId: string, id: string, signal: AbortSignal) => {
  const file = await core
    .forOrg(orgId)
    .files.get({ id }, { signal })
    .catch((error: unknown) => {
      if (error instanceof ORPCError && error.code === 'NOT_FOUND') return null;

      throw error;
    });

  if (!file?.downloadUrl) return null;

  const response = await fetch(storageUrl(file.downloadUrl), { signal });

  if (response.ok && response.body) return { name: file.name, bytes: response.body };

  await response.body?.cancel();

  if (GONE.has(response.status)) return null;

  throw new Error(`HTTP ${response.status} reading a file from storage`);
};

/** A note for whoever opens the ZIP: it can't know their language, so it says it in both. */
const missingNote = (names: string[]) =>
  [
    'These files are no longer in storage, so they are not in this ZIP:',
    'Эдгээр файл хадгалах санд байхгүй болсон тул энэ ZIP-д орсонгүй:',
    '',
    ...names,
    '',
  ].join('\r\n');

/**
 * The ZIP's entries, one at a time: each file's link is asked for as the ZIP gets to it, since core's
 * links live for minutes and a ZIP can take hours.
 */
async function* entriesOf(orgId: string, files: ZipFile[], signal: AbortSignal) {
  const pathOf = zipPaths(files.map((file) => file.folders));
  const missing: string[] = [];

  for await (const file of ReadableStream.from(files)) {
    // One more try: a connection dropped once must not cost a ZIP of thousands of files.
    const stored = await openStored(orgId, file.fileId, signal).catch((error: unknown) => {
      if (signal.aborted) throw error;

      return openStored(orgId, file.fileId, signal);
    });

    if (stored) {
      yield {
        name: pathOf(file.folders, safeName(withExtension(file.name, stored.name))),
        input: stored.bytes,
        size: file.size,
        lastModified: file.createdAt,
      };
    } else {
      missing.push([...file.folders, file.name].join('/'));
    }
  }

  if (missing.length) {
    yield { name: pathOf([], 'missing-files.txt'), input: missingNote(missing) };
  }
}

const downloadOf = async (token: unknown) => {
  const opened = typeof token === 'string' ? readDownload(token) : null;

  if (!opened) return null;

  const [download] = await withOrg(opened.orgId, (tx) =>
    tx.select().from(fileDownloads).where(eq(fileDownloads.id, opened.id)),
  );

  return download ?? null;
};

/** Whether the browser left before the end, rather than the ZIP failing. */
const isCancelled = (error: unknown) =>
  error instanceof Error && 'code' in error && error.code === 'ERR_STREAM_PREMATURE_CLOSE';

/**
 * Streams the ZIP a link opens, uncompressed: media is compressed already. A failure cuts the
 * connection, so the browser shows a failed download and not a ZIP that lacks files.
 */
export const sendZip: RequestHandler = async (req, res) => {
  const download = await downloadOf(req.query.token);

  res.set('cache-control', 'private, no-store');

  if (!download) {
    res.status(404).type('text/plain');
    res.send('This download link no longer works. Start the download again in erxes.');

    return;
  }

  res.attachment(download.name);

  if (req.method === 'HEAD') {
    res.end();

    return;
  }

  // The browser starts the download now; a failure at the first file then fails it, not the page.
  res.flushHeaders();

  const { id, orgId, files } = download;
  const stop = new AbortController();

  // Finished, failed or cancelled in the browser: nothing more is read from storage.
  res.once('close', () => stop.abort());

  try {
    const zip = makeZip(entriesOf(orgId, files, stop.signal));

    await pipeline(Readable.fromWeb(zip), res);
  } catch (error) {
    const facts = { orgId, downloadId: id, files: files.length };

    if (isCancelled(error)) logger.info(facts, 'ZIP cancelled');
    else logger.error({ err: error, ...facts }, 'ZIP failed');
  }
};
