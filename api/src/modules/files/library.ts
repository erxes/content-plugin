import type { PluginMember } from '@erxes/plugin-sdk';
import { sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import type { z } from 'zod';
import { core, PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { libraryFiles } from '#/db/schema/files.ts';
import { isOwner } from '../access.ts';
import { columnsOf } from '../outputs.ts';

export const fileColumns = columnsOf(libraryFiles);

export const LibraryFile = createSelectSchema(libraryFiles).omit({ orgId: true });

export type LibraryFile = z.infer<typeof LibraryFile>;

/** Files looked up in core in one call: it takes 6,500 characters of ids, 100 for the longest. */
export const CORE_LIST_LIMIT = 60;

/** The files core has of these. */
export const storedFiles = async (orgId: string, fileIds: string[]) =>
  (await core.forOrg(orgId).files.list({ ids: fileIds.join(',') })).data;

type StoredFile = Awaited<ReturnType<typeof storedFiles>>[number];

/** Whether the member may change files others uploaded. */
export const managesFiles = (member: PluginMember) =>
  isOwner(member) || member.can(PERMISSIONS.files);

/** Puts core's files in the website's library; the ones it has already stay as they are. */
export const addToLibrary = async (
  tx: Tx,
  { websiteId, folderId = null }: { websiteId: string; folderId?: string | null },
  files: StoredFile[],
) => {
  const ready = files.filter((file) => file.status === 'ready');

  if (!ready.length) return [];

  return tx
    .insert(libraryFiles)
    .values(
      ready.map((file) => ({
        orgId: sql`current_setting('app.org_id')`,
        websiteId,
        folderId,
        fileId: file.id,
        url: file.url,
        name: file.name,
        contentType: file.contentType,
        size: file.size,
        uploadedBy: file.actorType === 'user' ? file.actorId : null,
        createdAt: new Date(file.createdAt),
      })),
    )
    .onConflictDoNothing()
    .returning(fileColumns);
};
