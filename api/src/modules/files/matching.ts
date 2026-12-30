import type { PluginMember } from '@erxes/plugin-sdk';
import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { and, eq, exists, ilike, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { FILE_KINDS } from '#/db/enums.ts';
import { fileUses, libraryFiles } from '#/db/schema/files.ts';
import { visibleFiles } from './library.ts';

/** What narrows a library's files, besides their folder. */
export const FileFilters = z.object({
  kinds: z.array(z.enum(FILE_KINDS)).optional(),
  search: z.string().trim().max(200).optional(),
  filter: FilterParam.optional(),
});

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

const naming = (words: string | undefined) => {
  if (!words) return undefined;

  const pattern = `%${escapeLike(words)}%`;

  return or(
    ilike(libraryFiles.name, pattern),
    ilike(libraryFiles.alt, pattern),
    ilike(libraryFiles.caption, pattern),
    ilike(libraryFiles.credit, pattern),
  );
};

/** The files the filters leave of those the member may see. */
export const matchingFiles = (
  tx: Tx,
  member: PluginMember,
  { kinds, search, filter }: z.infer<typeof FileFilters>,
) =>
  and(
    visibleFiles(member),
    kinds?.length ? inArray(libraryFiles.kind, kinds) : undefined,
    naming(search),
    compileFilter(fieldsOf(tx), filter, { me: member.userId }),
  );
