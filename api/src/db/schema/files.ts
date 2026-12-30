import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  foreignKey,
  index,
  jsonb,
  primaryKey,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { createdAt, id, orgId, updatedAt, websiteId } from '../columns.ts';
import { FILE_HOLDERS, FILE_KINDS, FILE_SOURCES } from '../enums.ts';
import { table } from '../table.ts';
import type { ZipFile } from './shapes.ts';
import { websiteRef } from './website-ref.ts';

export const FILE_FOLDER_NAME_INDEX = 'content_file_folders_website_name_key';

/**
 * A folder of a website's media library, in another or at the top. Deleting it moves what it holds
 * up to where it was.
 */
export const fileFolders = table(
  'file_folders',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    /** The folder it is in; null: the top. */
    parentId: text(),
    name: text().notNull(),
    /** Every member sees its files, and those of the folders in it, whoever uploaded them. */
    shared: boolean().notNull().default(false),
    createdBy: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_file_folders_website_fkey', t),
    foreignKey({
      name: 'content_file_folders_parent_fkey',
      columns: [t.parentId],
      foreignColumns: [t.id],
    }),
    uniqueIndex(FILE_FOLDER_NAME_INDEX).on(
      t.orgId,
      t.websiteId,
      sql`coalesce(${t.parentId}, '')`,
      sql`lower(${t.name})`,
    ),
  ],
);

const kindOf = (contentType: string) =>
  sql.raw(`case
    when ${contentType} like 'image/%' then 'image'
    when ${contentType} like 'video/%' then 'video'
    when ${contentType} like 'audio/%' then 'audio'
    when ${contentType} like 'text/%' or ${contentType} like 'application/pdf%'
      or ${contentType} like '%document%' or ${contentType} like '%word%'
      or ${contentType} like '%excel%' or ${contentType} like '%sheet%'
      or ${contentType} like '%powerpoint%' or ${contentType} like '%presentation%' then 'document'
    else 'other'
  end`);

/** A core file in a website's media library, with what members wrote about it. Core keeps the bytes. */
export const libraryFiles = table(
  'files',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    /** The file in core. */
    fileId: text().notNull(),
    /** Its address for members, which posts and fields hold. */
    url: text().notNull(),
    folderId: text(),
    name: text().notNull(),
    contentType: text().notNull(),
    kind: text({ enum: FILE_KINDS }).notNull().generatedAlwaysAs(kindOf('content_type')),
    /** Bytes. */
    size: bigint({ mode: 'number' }).notNull(),
    /** What an image shows, in words: a field that takes it from the library starts with it. */
    alt: text().notNull().default(''),
    caption: text().notNull().default(''),
    /** Who made it, such as a photographer. */
    credit: text().notNull().default(''),
    /** The member who uploaded it; null: a job or the website's server. */
    uploadedBy: text(),
    /** When it was uploaded. */
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_files_website_fkey', t),
    foreignKey({
      name: 'content_files_folder_fkey',
      columns: [t.folderId],
      foreignColumns: [fileFolders.id],
    }).onDelete('set null'),
    uniqueIndex('content_files_website_file_key').on(t.orgId, t.websiteId, t.fileId),
    index('content_files_website_created_idx').on(
      t.orgId,
      t.websiteId,
      t.createdAt.desc(),
      t.id.desc(),
    ),
    index('content_files_folder_idx')
      .on(t.orgId, t.folderId)
      .where(sql`${t.folderId} is not null`),
  ],
);

/**
 * Which records hold which core files, kept by triggers on their tables (migration 0052's
 * `content_index_files`), whatever saved them. `language` is a translation's, or empty for the
 * record itself.
 */
export const fileUses = table(
  'file_uses',
  {
    orgId: orgId(),
    websiteId: websiteId(),
    fileId: text().notNull(),
    objectType: text({ enum: FILE_HOLDERS }).notNull(),
    objectId: text().notNull(),
    language: text().notNull(),
    /** Whether the files job has added the file to the website's library, or found core lacks it. */
    listed: boolean().notNull().default(false),
  },
  (t) => [
    primaryKey({
      name: 'content_file_uses_pkey',
      columns: [t.orgId, t.fileId, t.objectType, t.objectId, t.language],
    }),
    websiteRef('content_file_uses_website_fkey', t),
    index('content_file_uses_object_idx').on(t.orgId, t.objectType, t.objectId, t.language),
    index('content_file_uses_unlisted_idx')
      .on(t.orgId, t.websiteId, t.fileId)
      .where(sql`not ${t.listed}`),
  ],
);

/**
 * What was saved before the media library, still to be read for the files it uses: a website's
 * rows of one table. The files job works through them in id order and deletes this row when done.
 */
export const fileScans = table(
  'file_scans',
  {
    orgId: orgId(),
    websiteId: websiteId(),
    /** The table read, without its `content_`. */
    source: text({ enum: FILE_SOURCES }).notNull(),
    /** The last row read; empty: none yet. */
    afterId: text().notNull().default(''),
  },
  (t) => [
    primaryKey({ name: 'content_file_scans_pkey', columns: [t.orgId, t.websiteId, t.source] }),
    websiteRef('content_file_scans_website_fkey', t),
  ],
);

/**
 * The files of a ZIP a member asked for, as its link found them, with the names they get in it: too
 * many for an address. The daily job forgets old ones.
 */
export const fileDownloads = table(
  'file_downloads',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    /** The ZIP's own name. */
    name: text().notNull(),
    files: jsonb().$type<ZipFile[]>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    websiteRef('content_file_downloads_website_fkey', t),
    index('content_file_downloads_created_idx').on(t.orgId, t.createdAt),
  ],
);
