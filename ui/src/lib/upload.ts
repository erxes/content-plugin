import { orpc } from '@erxes/core-contract/client';
import type { Attachment } from './types.ts';

/**
 * Sends the bytes where core said, as web's own file storage does: the upload target is storage
 * (core's disk or the organisation's bucket), not an API, so it is no oRPC call.
 */
const put = (url: string, headers: Record<string, string>, file: File) =>
  new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();

    request.open('PUT', url);

    for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value);

    request.addEventListener('load', () =>
      request.status >= 200 && request.status < 300
        ? resolve()
        : reject(new Error(`The upload failed (${request.status})`)),
    );
    request.addEventListener('error', () =>
      reject(new Error('The upload failed: check your connection')),
    );
    request.send(file);
  });

/** Browsers leave some types empty; core needs one. */
const contentTypeOf = (file: File) => file.type || 'application/octet-stream';

/**
 * Stores a file in core as erxes-ui's upload does (core checks it against the organisation's
 * settings, the browser sends the bytes where core says, core confirms them) and resolves to the
 * attachment to keep, or throws why it failed. For files a field waits on together, a PDF and its
 * page images: erxes-ui's `useUpload` reports a file only when it is stored.
 */
export const storeFile = async (file: File): Promise<Attachment> => {
  const type = contentTypeOf(file);

  const { file: pending, upload } = await orpc.files.createUpload.call({
    name: file.name,
    contentType: type,
    size: file.size,
  });

  await put(upload.url, upload.headers, file);

  const stored = await orpc.files.complete.call({ id: pending.id });

  return { url: stored.url, name: file.name, type, size: file.size };
};

/** How many files go up at once: enough to be quick, few enough not to flood core. */
const AT_ONCE = 4;

/** Runs `run` on each file, a few at a time, and resolves to the results in the same order. */
const inTurns = async <T>(files: File[], run: (file: File) => Promise<T>): Promise<T[]> => {
  if (!files.length) return [];

  const turn = await Promise.all(files.slice(0, AT_ONCE).map(run));

  return [...turn, ...(await inTurns(files.slice(AT_ONCE), run))];
};

/** Stores files a few at a time and resolves to their attachments in the same order. */
export const storeFiles = (files: File[], onStored: () => void): Promise<Attachment[]> =>
  inTurns(files, async (file) => {
    const stored = await storeFile(file);

    onStored();

    return stored;
  });

/** A file stored, or why it was not. */
export type Upload =
  | { file: File; stored: Attachment }
  | { file: File; stored: null; error: unknown };

/** Stores files that don't depend on each other: one refused leaves the others stored. */
export const storeEach = (files: File[], onDone: () => void): Promise<Upload[]> =>
  inTurns(files, async (file) => {
    try {
      return { file, stored: await storeFile(file) };
    } catch (error) {
      return { file, stored: null, error };
    } finally {
      onDone();
    }
  });
