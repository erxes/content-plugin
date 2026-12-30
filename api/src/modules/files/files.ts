import type { PluginMember } from '@erxes/plugin-sdk';
import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, count, desc, eq, exists, ilike, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { type Tx, withOrg } from '#/db/client.ts';
import { FILE_KINDS } from '#/db/enums.ts';
import { fileUses, libraryFiles } from '#/db/schema/files.ts';
import { callsCore, reads, writes } from '#/orpc.ts';
import { openWebsite, requireAny } from '../access.ts';
import { changedFields, trackFields } from '../activity.ts';
import { changeEntries, recordActivity, recordChanges } from '../activity-log/record.ts';
import { BatchIds, Id, Paging } from '../inputs.ts';
import { openFolder } from './folders.ts';
import {
  addToLibrary,
  CORE_LIST_LIMIT,
  fileColumns,
  LibraryFile,
  managesFiles,
  storedFiles,
  visibleFiles,
} from './library.ts';

const noSuchFile = () => new ORPCError('NOT_FOUND', { message: 'No such file' });

/** Whether any record of the organisation holds the file. */
const usesOf = (tx: Tx) =>
  tx
    .select({ one: sql`1` })
    .from(fileUses)
    .where(eq(fileUses.fileId, libraryFiles.fileId));

const fieldsOf = (tx: Tx) =>
  ({
    'subject.name': { type: 'text', expr: libraryFiles.name },
    'subject.kind': { type: 'select', expr: libraryFiles.kind },
    'subject.alt': { type: 'text', expr: libraryFiles.alt },
    'subject.credit': { type: 'text', expr: libraryFiles.credit },
    'subject.folderId': { type: 'select', expr: libraryFiles.folderId },
    'subject.uploadedBy': { type: 'member', expr: libraryFiles.uploadedBy },
    'subject.used': { type: 'boolean', expr: sql`${exists(usesOf(tx))}` },
    'subject.size': { type: 'number', expr: sql`(${libraryFiles.size} / 1048576.0)` },
    'subject.createdAt': { type: 'date', expr: libraryFiles.createdAt },
  }) satisfies FilterFields;

const matching = (words: string | undefined) => {
  if (!words) return undefined;

  const pattern = `%${escapeLike(words)}%`;

  return or(
    ilike(libraryFiles.name, pattern),
    ilike(libraryFiles.alt, pattern),
    ilike(libraryFiles.caption, pattern),
    ilike(libraryFiles.credit, pattern),
  );
};

const list = reads(PERMISSIONS.view)
  .route({
    summary:
      "Lists a website's media library, newest first, by folder, kind, search or filter: every file uploaded for it or used in its content. A member without `file.all_uploaders` or `file.manage` gets only their own and those in shared folders",
  })
  .input(
    Paging.extend({
      websiteId: Id,
      folderId: Id.optional(),
      kinds: z.array(z.enum(FILE_KINDS)).optional(),
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
    }),
  )
  .output(z.object({ files: z.array(LibraryFile), totalCount: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);

    const where = and(
      eq(libraryFiles.websiteId, website.id),
      visibleFiles(member),
      input.folderId ? eq(libraryFiles.folderId, input.folderId) : undefined,
      input.kinds?.length ? inArray(libraryFiles.kind, input.kinds) : undefined,
      matching(input.search),
      compileFilter(fieldsOf(tx), input.filter, { me: member.userId }),
    );

    const rows = await tx
      .select(fileColumns)
      .from(libraryFiles)
      .where(where)
      .orderBy(desc(libraryFiles.createdAt), desc(libraryFiles.id))
      .limit(input.perPage)
      .offset((input.page - 1) * input.perPage);

    const [total] = await tx.select({ value: count() }).from(libraryFiles).where(where);

    return { files: rows, totalCount: total?.value ?? 0 };
  });

/** The files, all of them ones the member may see on websites they may open, or none. */
export const openFiles = async (tx: Tx, member: PluginMember, asked: string[]) => {
  const ids = [...new Set(asked)];

  const found = await tx
    .select(fileColumns)
    .from(libraryFiles)
    .where(and(inArray(libraryFiles.id, ids), visibleFiles(member)))
    .orderBy(libraryFiles.id);

  if (found.length !== ids.length) throw noSuchFile();

  const websiteIds = [...new Set(found.map((file) => file.websiteId))];

  await Promise.all(websiteIds.map((websiteId) => openWebsite(tx, member, websiteId)));

  return found;
};

export const openFile = async (tx: Tx, member: PluginMember, id: string) => {
  const [file] = await openFiles(tx, member, [id]);

  if (!file) throw noSuchFile();

  return file;
};

/** `openFiles`, refused unless each is the member's own upload or they manage the library. */
export const changeableFiles = async (tx: Tx, member: PluginMember, ids: string[]) => {
  const found = await openFiles(tx, member, ids);

  if (!managesFiles(member) && found.some((file) => file.uploadedBy !== member.userId)) {
    throw new ORPCError('FORBIDDEN', { message: 'You can only change files you uploaded' });
  }

  return found;
};

export const objectOf = ({
  id,
  websiteId,
  name,
}: Pick<LibraryFile, 'id' | 'websiteId' | 'name'>) => ({
  websiteId,
  objectType: 'file' as const,
  objectId: id,
  objectName: name,
});

const get = reads(PERMISSIONS.view)
  .route({ summary: 'Returns one file of a media library' })
  .input(z.object({ id: Id }))
  .output(LibraryFile)
  .handler(({ input, context: { tx, member } }) => openFile(tx, member, input.id));

/** Whoever writes or lays out content uploads to the library; a member who only views it doesn't. */
const UPLOADERS = [
  PERMISSIONS.publish,
  PERMISSIONS.submit,
  PERMISSIONS.edit,
  PERMISSIONS.manage,
  PERMISSIONS.files,
  PERMISSIONS.banners,
];

const add = callsCore(PERMISSIONS.view)
  .route({
    summary:
      "Puts files the member uploaded to core in a website's media library, up to 60 at once; answers the ones it lacked",
  })
  .input(
    z.object({
      websiteId: Id,
      fileIds: z.array(Id).min(1).max(CORE_LIST_LIMIT),
      folderId: Id.optional(),
    }),
  )
  .output(z.array(LibraryFile))
  .handler(async ({ input, context: { member } }) => {
    requireAny(member, ...UPLOADERS);

    const stored = await storedFiles(member.orgId, input.fileIds);

    // Another member's file could be a private one of another plugin's.
    const own = stored.filter(
      (file) => file.actorType === 'user' && file.actorId === member.userId,
    );

    return withOrg(member.orgId, async (tx) => {
      const website = await openWebsite(tx, member, input.websiteId);

      if (input.folderId) await folderOn(tx, member, input.folderId, [website.id]);

      const added = await addToLibrary(
        tx,
        { websiteId: website.id, folderId: input.folderId },
        own,
      );

      await recordActivity(
        tx,
        member,
        added.map((file) => ({ ...objectOf(file), action: 'created' })),
      );

      return added;
    });
  });

/** The folder, refused unless it is on every one of the websites. */
const folderOn = async (tx: Tx, member: PluginMember, id: string, websiteIds: string[]) => {
  const folder = await openFolder(tx, member, id);

  if (websiteIds.some((websiteId) => websiteId !== folder.websiteId)) {
    throw new ORPCError('BAD_REQUEST', { message: 'The folder is on another website' });
  }
};

const TRACKED = trackFields<keyof LibraryFile>(['name', 'alt', 'credit', 'folderId'], ['caption']);

const update = writes(PERMISSIONS.view)
  .route({
    summary:
      "Changes a file's name, alt text, caption, credit or folder in the library; posts that use it already keep theirs",
  })
  .input(
    z.object({
      id: Id,
      name: z.string().trim().min(1).max(500).optional(),
      alt: z.string().trim().max(500).optional(),
      caption: z.string().trim().max(1000).optional(),
      credit: z.string().trim().max(300).optional(),
      folderId: Id.nullable().optional(),
    }),
  )
  .output(LibraryFile)
  .handler(async ({ input: { id, ...change }, context: { tx, member } }) => {
    const [existing] = await changeableFiles(tx, member, [id]);

    if (!existing) throw noSuchFile();

    if (change.folderId) await folderOn(tx, member, change.folderId, [existing.websiteId]);

    const [file] = await tx
      .update(libraryFiles)
      .set({ ...change, updatedAt: new Date() })
      .where(eq(libraryFiles.id, id))
      .returning(fileColumns);

    if (!file) throw noSuchFile();

    await recordChanges(tx, member, objectOf(file), { before: existing, after: file }, TRACKED);

    return file;
  });

const move = writes(PERMISSIONS.view)
  .route({
    summary:
      'Moves up to 500 files of a website to one of its folders, or out of any with null, all or none',
  })
  .input(z.object({ ids: BatchIds, folderId: Id.nullable() }))
  .output(z.object({ count: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const found = await changeableFiles(tx, member, input.ids);

    if (input.folderId) {
      await folderOn(
        tx,
        member,
        input.folderId,
        found.map((file) => file.websiteId),
      );
    }

    await tx
      .update(libraryFiles)
      .set({ folderId: input.folderId, updatedAt: new Date() })
      .where(
        inArray(
          libraryFiles.id,
          found.map((file) => file.id),
        ),
      );

    await recordActivity(
      tx,
      member,
      found.flatMap((file) =>
        changeEntries(
          objectOf(file),
          changedFields(file, { ...file, folderId: input.folderId }, TRACKED),
        ),
      ),
    );

    return { count: found.length };
  });

export const fileProcedures = { list, get, add, update, move };
