import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, asc, eq, inArray, lt, type SQL, sql } from 'drizzle-orm';
import { z } from 'zod';
import { config } from '#/config.ts';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { fileDownloads, fileFolders, libraryFiles } from '#/db/schema/files.ts';
import { writes } from '#/orpc.ts';
import { Expiry, tokens } from '#/tokens.ts';
import { openWebsite, type Website } from '../access.ts';
import { recordActivity } from '../activity-log/record.ts';
import { Id } from '../inputs.ts';
import { openFiles } from './files.ts';
import { visibleFiles } from './library.ts';
import { FileFilters, matchingFiles } from './matching.ts';
import { safeName } from './zip-names.ts';

/** The most one ZIP holds. */
const MAX_FILES = 5000;
const MAX_BYTES = 5 * 1024 ** 3;

/** How long a download link works: the browser follows it at once. */
const LINK_MINUTES = 5;

/** Where a ZIP is served, outside the procedures: a plain download sends no session token. */
export const ZIP_PATH = '/api/downloads/files.zip';

const links = tokens(
  'file-download',
  Expiry.extend({ orgId: z.string(), id: z.string() }),
  LINK_MINUTES * 60,
);

/** The ZIP a link's token opens, or null when it is not one of ours or has expired. */
export const readDownload = links.read;

interface Folder {
  id: string;
  name: string;
  parentId: string | null;
}

/** The website's folders, and each one's path from the top, itself last. */
const foldersOf = async (tx: Tx, websiteId: string) => {
  const rows = await tx
    .select({ id: fileFolders.id, name: fileFolders.name, parentId: fileFolders.parentId })
    .from(fileFolders)
    .where(eq(fileFolders.websiteId, websiteId));

  const byId = new Map<string | null, Folder>(rows.map((folder) => [folder.id, folder]));

  const pathOf = (id: string) => {
    const path: Folder[] = [];

    for (let folder = byId.get(id); folder; folder = byId.get(folder.parentId)) path.push(folder);

    return path.toReversed();
  };

  return new Map(rows.map((folder) => [folder.id, pathOf(folder.id)]));
};

type Folders = Awaited<ReturnType<typeof foldersOf>>;

/** The files a ZIP takes, oldest first, so the first of two with one name keeps it. */
const filesFor = async (tx: Tx, where: SQL | undefined) => {
  // One more than a ZIP holds says there are too many, however many there are.
  const files = await tx
    .select({
      fileId: libraryFiles.fileId,
      folderId: libraryFiles.folderId,
      name: libraryFiles.name,
      size: libraryFiles.size,
      createdAt: libraryFiles.createdAt,
    })
    .from(libraryFiles)
    .where(where)
    .orderBy(asc(libraryFiles.createdAt), asc(libraryFiles.id))
    .limit(MAX_FILES + 1);

  if (!files.length) {
    throw new ORPCError('BAD_REQUEST', { message: 'There are no files to download' });
  }

  const bytes = files.reduce((total, file) => total + file.size, 0);

  if (files.length > MAX_FILES || bytes > MAX_BYTES) {
    throw new ORPCError('BAD_REQUEST', {
      message:
        'One ZIP holds up to 5,000 files and 5 GB. Choose a folder, or narrow the list with search and filters.',
    });
  }

  return files;
};

const ZipLink = z.object({
  /** The ZIP's address, which needs no session token. */
  url: z.string(),
  files: z.number(),
  expiresInMinutes: z.number(),
});

/** Keeps the list of files, logs the download and gives its link. */
const linkTo = async (
  tx: Tx,
  member: PluginMember,
  from: { website: Website; folders: Folders; folder?: Folder },
  files: Awaited<ReturnType<typeof filesFor>>,
): Promise<z.infer<typeof ZipLink>> => {
  const { website, folders, folder } = from;

  const steps = new Map(
    [...folders].map(([id, path]) => [id, path.map((each) => safeName(each.name))]),
  );

  const [download] = await tx
    .insert(fileDownloads)
    .values({
      orgId: website.orgId,
      websiteId: website.id,
      name: `${safeName(folder?.name ?? website.name)}.zip`,
      files: files.map(({ fileId, folderId, name, size, createdAt }) => ({
        fileId,
        folders: steps.get(folderId ?? '') ?? [],
        name,
        size,
        createdAt: createdAt.toISOString(),
      })),
    })
    .returning({ id: fileDownloads.id });

  if (!download) throw new ORPCError('INTERNAL_SERVER_ERROR');

  await recordActivity(tx, member, [
    {
      websiteId: website.id,
      objectType: folder ? 'fileFolder' : 'website',
      objectId: (folder ?? website).id,
      objectName: (folder ?? website).name,
      action: 'downloaded',
      details: { files: String(files.length) },
    },
  ]);

  const token = links.sign({ orgId: website.orgId, id: download.id });

  return {
    url: `${config.publicUrl}${ZIP_PATH}?token=${token}`,
    files: files.length,
    expiresInMinutes: LINK_MINUTES,
  };
};

const downloadSelected = writes(PERMISSIONS.downloadFiles)
  .route({
    summary:
      'Gives a link, for 5 minutes, to a ZIP of the chosen files of one website, in their folders; up to 5,000 files and 5 GB',
  })
  .input(z.object({ ids: z.array(Id).min(1).max(MAX_FILES) }))
  .output(ZipLink)
  .handler(async ({ input, context: { tx, member } }) => {
    const chosen = await openFiles(tx, member, input.ids);
    const websiteIds = [...new Set(chosen.map((file) => file.websiteId))];
    const folderIds = [...new Set(chosen.map((file) => file.folderId))];
    const [websiteId] = websiteIds;

    if (!websiteId || websiteIds.length > 1) {
      throw new ORPCError('BAD_REQUEST', { message: 'Choose files of one website' });
    }

    const website = await openWebsite(tx, member, websiteId);
    const folders = await foldersOf(tx, websiteId);

    const files = await filesFor(
      tx,
      // Checked again: a folder may have stopped being shared since `openFiles` looked.
      and(inArray(libraryFiles.id, input.ids), visibleFiles(member)),
    );

    const folder = folderIds.length === 1 ? folders.get(folderIds[0] ?? '')?.at(-1) : undefined;

    return linkTo(tx, member, { website, folders, folder }, files);
  });

const downloadAll = writes(PERMISSIONS.downloadFiles)
  .route({
    summary:
      "Gives a link, for 5 minutes, to a ZIP of a website's media library, or of one folder and all folders in it, in their folders: every file the member may see that the search and filters leave; up to 5,000 files and 5 GB",
  })
  .input(FileFilters.extend({ websiteId: Id, folderId: Id.optional() }))
  .output(ZipLink)
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const folders = await foldersOf(tx, website.id);
    const folder = input.folderId ? folders.get(input.folderId)?.at(-1) : undefined;

    if (input.folderId && !folder) throw new ORPCError('NOT_FOUND', { message: 'No such folder' });

    const inside = [...folders].flatMap(([id, path]) =>
      path.some((each) => each === folder) ? [id] : [],
    );

    const files = await filesFor(
      tx,
      and(
        eq(libraryFiles.websiteId, website.id),
        folder ? inArray(libraryFiles.folderId, inside) : undefined,
        matchingFiles(tx, member, input),
      ),
    );

    return linkTo(tx, member, { website, folders, folder }, files);
  });

/** Forgets the lists of ZIPs whose links stopped working long ago, for core's daily job. */
export const removeOldDownloads = async (tx: Tx) => {
  await tx.delete(fileDownloads).where(lt(fileDownloads.createdAt, sql`now() - interval '1 day'`));
};

export const fileDownloadProcedures = { downloadSelected, downloadAll };
