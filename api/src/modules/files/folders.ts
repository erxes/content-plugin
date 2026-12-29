import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { asc, count, eq } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { type Tx, uniqueViolation } from '#/db/client.ts';
import { FILE_FOLDER_NAME_INDEX, fileFolders, libraryFiles } from '#/db/schema/files.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite } from '../access.ts';
import { trackFields } from '../activity.ts';
import { recordActivity, recordChanges } from '../activity-log/record.ts';
import { Id } from '../inputs.ts';
import { columnsOf, Removed } from '../outputs.ts';

const columns = columnsOf(fileFolders);

const FileFolder = createSelectSchema(fileFolders).omit({ orgId: true });

type FileFolder = z.infer<typeof FileFolder>;

const FolderName = z.string().trim().min(1).max(200);

/** The folder, on a website the member may open. */
export const openFolder = async (tx: Tx, member: PluginMember, id: string) => {
  const [folder] = await tx.select(columns).from(fileFolders).where(eq(fileFolders.id, id));

  if (!folder) throw new ORPCError('NOT_FOUND', { message: 'No such folder' });

  await openWebsite(tx, member, folder.websiteId);

  return folder;
};

const list = reads(PERMISSIONS.view)
  .route({
    summary: "Lists a website's media library folders, by name, each with how many files it holds",
  })
  .input(z.object({ websiteId: Id }))
  .output(z.array(FileFolder.extend({ fileCount: z.number() })))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);

    return tx
      .select({ ...columns, fileCount: count(libraryFiles.id) })
      .from(fileFolders)
      .leftJoin(libraryFiles, eq(libraryFiles.folderId, fileFolders.id))
      .where(eq(fileFolders.websiteId, website.id))
      .groupBy(fileFolders.id)
      .orderBy(asc(fileFolders.name));
  });

const get = reads(PERMISSIONS.view)
  .route({ summary: 'Returns one media library folder' })
  .input(z.object({ id: Id }))
  .output(FileFolder)
  .handler(({ input, context: { tx, member } }) => openFolder(tx, member, input.id));

const nameTaken = (error: unknown): never => {
  if (uniqueViolation(error) === FILE_FOLDER_NAME_INDEX) {
    throw new ORPCError('CONFLICT', { message: 'A folder has this name already' });
  }

  throw error;
};

const objectOf = ({ id, websiteId, name }: FileFolder) => ({
  websiteId,
  objectType: 'fileFolder' as const,
  objectId: id,
  objectName: name,
});

const create = writes(PERMISSIONS.files)
  .route({ summary: "Makes a folder in a website's media library" })
  .input(z.object({ websiteId: Id, name: FolderName }))
  .output(FileFolder)
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);

    const [folder] = await tx
      .insert(fileFolders)
      .values({ ...input, orgId: website.orgId, createdBy: member.userId })
      .returning(columns)
      .catch(nameTaken);

    if (!folder) throw new ORPCError('INTERNAL_SERVER_ERROR');

    await recordActivity(tx, member, [{ ...objectOf(folder), action: 'created' }]);

    return folder;
  });

const TRACKED = trackFields<keyof FileFolder>(['name']);

const update = writes(PERMISSIONS.files)
  .route({ summary: 'Renames a media library folder' })
  .input(z.object({ id: Id, name: FolderName }))
  .output(FileFolder)
  .handler(async ({ input, context: { tx, member } }) => {
    const existing = await openFolder(tx, member, input.id);

    const [folder] = await tx
      .update(fileFolders)
      .set({ name: input.name, updatedAt: new Date() })
      .where(eq(fileFolders.id, input.id))
      .returning(columns)
      .catch(nameTaken);

    if (!folder) throw new ORPCError('NOT_FOUND', { message: 'No such folder' });

    await recordChanges(tx, member, objectOf(folder), { before: existing, after: folder }, TRACKED);

    return folder;
  });

const remove = writes(PERMISSIONS.files)
  .route({ summary: 'Deletes a media library folder; its files stay in the library' })
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    const existing = await openFolder(tx, member, input.id);

    await tx.delete(fileFolders).where(eq(fileFolders.id, input.id));
    await recordActivity(tx, member, [{ ...objectOf(existing), action: 'deleted' }]);

    return { id: input.id };
  });

export const fileFolderProcedures = { list, get, create, update, remove };
