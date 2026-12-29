import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { unionAll } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { FILE_HOLDERS } from '#/db/enums.ts';
import { banners } from '#/db/schema/banners.ts';
import { fileUses, libraryFiles } from '#/db/schema/files.ts';
import { menuItems, pages } from '#/db/schema/pages.ts';
import { categories, posts, tags } from '#/db/schema/posts.ts';
import { websites } from '#/db/schema/websites.ts';
import { reads, writes } from '#/orpc.ts';
import { canOpen } from '../access.ts';
import { recordActivity } from '../activity-log/record.ts';
import { BatchIds, Id } from '../inputs.ts';
import { postScopes, visiblePosts } from '../post-scope.ts';
import { changeableFiles, objectOf, openFile } from './files.ts';

/** Records a file's page names; the rest are counted. */
const SHOWN = 100;

const FileUse = z.object({
  websiteId: z.string(),
  websiteName: z.string(),
  objectType: z.enum(FILE_HOLDERS),
  objectId: z.string(),
  objectName: z.string(),
  /** A record in the Trash keeps its files until it is deleted for good. */
  trashed: z.boolean(),
});

const named = (table: typeof pages | typeof categories | typeof tags) => ({
  id: table.id,
  name: sql<string>`${table.name}`,
  trashed: sql<boolean>`${table.deletedAt} is not null`,
});

/** The records that hold the file and that the member may open, as `(id, name, trashed)`. */
const holdersOf = async (tx: Tx, member: PluginMember, fileId: string) => {
  const heldBy = (type: (typeof FILE_HOLDERS)[number]) =>
    tx
      .select({ id: fileUses.objectId })
      .from(fileUses)
      .where(and(eq(fileUses.fileId, fileId), eq(fileUses.objectType, type)));

  const never = sql<boolean>`false`;

  return unionAll(
    tx
      .select({
        id: posts.id,
        name: sql<string>`${posts.title}`,
        trashed: sql<boolean>`${posts.deletedAt} is not null`,
      })
      .from(posts)
      .where(
        and(inArray(posts.id, heldBy('post')), visiblePosts(member, await postScopes(tx, member))),
      ),
    tx
      .select(named(pages))
      .from(pages)
      .where(inArray(pages.id, heldBy('page'))),
    tx
      .select(named(categories))
      .from(categories)
      .where(inArray(categories.id, heldBy('category'))),
    tx
      .select(named(tags))
      .from(tags)
      .where(inArray(tags.id, heldBy('tag'))),
    tx
      .select({
        id: menuItems.id,
        name: sql<string>`${menuItems.label}`,
        trashed: sql<boolean>`${menuItems.deletedAt} is not null`,
      })
      .from(menuItems)
      .where(inArray(menuItems.id, heldBy('menu'))),
    tx
      .select({ id: banners.id, name: sql<string>`${banners.name}`, trashed: never })
      .from(banners)
      .where(inArray(banners.id, heldBy('banner'))),
    tx
      .select({ id: websites.id, name: sql<string>`${websites.name}`, trashed: never })
      .from(websites)
      .where(inArray(websites.id, heldBy('website'))),
  );
};

const uses = reads(PERMISSIONS.view)
  .route({
    summary:
      'Lists what uses a file, on any website: posts, pages, categories, tags, menu entries, banners and website settings; counts the ones the member may not see',
  })
  .input(z.object({ id: Id }))
  .output(z.object({ uses: z.array(FileUse), totalCount: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const { fileId } = await openFile(tx, member, input.id);

    const held = await tx
      .selectDistinct({
        websiteId: fileUses.websiteId,
        websiteName: websites.name,
        objectType: fileUses.objectType,
        objectId: fileUses.objectId,
        opens: canOpen(member),
      })
      .from(fileUses)
      .innerJoin(websites, eq(websites.id, fileUses.websiteId))
      .where(eq(fileUses.fileId, fileId))
      .orderBy(asc(fileUses.objectType), asc(fileUses.objectId));

    const names = new Map(
      (await holdersOf(tx, member, fileId)).map(({ id, ...holder }) => [id, holder]),
    );

    const shown = held.flatMap(({ opens, ...use }) => {
      const holder = opens ? names.get(use.objectId) : undefined;

      return holder ? [{ ...use, objectName: holder.name, trashed: holder.trashed }] : [];
    });

    return { uses: shown.slice(0, SHOWN), totalCount: held.length };
  });

const usage = reads(PERMISSIONS.view)
  .route({ summary: 'Counts how many of up to 500 library files are in use on any website' })
  .input(z.object({ ids: BatchIds }))
  .output(z.object({ inUse: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const found = await changeableFiles(tx, member, input.ids);

    return { inUse: (await usedAmong(tx, found)).size };
  });

/** Which of the files some record holds. */
const usedAmong = async (tx: Tx, files: { fileId: string }[]) => {
  const rows = await tx
    .selectDistinct({ fileId: fileUses.fileId })
    .from(fileUses)
    .where(
      inArray(
        fileUses.fileId,
        files.map((file) => file.fileId),
      ),
    );

  return new Set(rows.map((row) => row.fileId));
};

const remove = writes(PERMISSIONS.view)
  .route({
    summary:
      'Takes up to 500 files out of the media library, all or none: refused with CONFLICT while one is in use, unless `evenUsed`. Answers the core files no other library has, for the member to delete from core',
  })
  .input(z.object({ ids: BatchIds, evenUsed: z.boolean().default(false) }))
  .output(z.object({ fileIds: z.array(z.string()) }))
  .handler(async ({ input, context: { tx, member } }) => {
    const found = await changeableFiles(tx, member, input.ids);

    if (!input.evenUsed && (await usedAmong(tx, found)).size) {
      throw new ORPCError('CONFLICT', { message: 'Some of these files are in use' });
    }

    const fileIds = found.map((file) => file.fileId);

    await tx.delete(libraryFiles).where(
      inArray(
        libraryFiles.id,
        found.map((file) => file.id),
      ),
    );
    await recordActivity(
      tx,
      member,
      found.map((file) => ({ ...objectOf(file), action: 'deleted' })),
    );

    // Out of these websites' libraries for good: the files job adds only what is not listed yet.
    await tx
      .update(fileUses)
      .set({ listed: true })
      .where(
        and(
          inArray(fileUses.fileId, fileIds),
          inArray(
            fileUses.websiteId,
            found.map((file) => file.websiteId),
          ),
        ),
      );

    const elsewhere = await tx
      .select({ fileId: libraryFiles.fileId })
      .from(libraryFiles)
      .where(inArray(libraryFiles.fileId, fileIds));

    const kept = new Set(elsewhere.map((file) => file.fileId));

    return { fileIds: fileIds.filter((fileId) => !kept.has(fileId)) };
  });

export const fileUseProcedures = { uses, usage, remove };
