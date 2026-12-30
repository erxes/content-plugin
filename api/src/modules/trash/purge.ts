import { asc } from 'drizzle-orm';
import { withOrg } from '#/db/client.ts';
import { removeOldAutosaves } from '../autosaves/autosaves.ts';
import { inOrder, repeatWhile } from '#/sequence.ts';
import { purgePostTrash } from '../posts/trash.ts';
import { destroyRows, KINDS, TrashKind } from './kinds.ts';
import { overdue } from './live.ts';
import { removeOldDownloads } from '../files/downloads.ts';

/** Rows deleted per transaction; a bigger backlog takes more transactions. */
const BATCH = 500;

/** Batches one run deletes of each kind. */
const ROUNDS = 100;

const purgeKind = (orgId: string, kind: TrashKind) =>
  repeatWhile(ROUNDS, () =>
    withOrg(orgId, async (tx) => {
      const { table } = KINDS[kind];

      const due = await tx
        .select({ id: table.id })
        .from(table)
        .where(overdue(table))
        .orderBy(asc(table.deletedAt))
        .limit(BATCH)
        .for('update', { skipLocked: true });

      const ids = due.map((row) => row.id);

      if (ids.length) await destroyRows(tx, null, kind, ids);

      return ids.length === BATCH;
    }),
  );

/**
 * Core's `posts.purge-trash` job, on the manifest's cron: deletes forever the organisation's
 * posts, pages, categories, tags and menu entries in the Trash for 30 days, editors' unsaved
 * text as old, and the lists of ZIPs downloaded before today. Safe to repeat.
 */
export const purgeTrash = async (orgId: string) => {
  await purgePostTrash(orgId);
  await inOrder(TrashKind.options, (kind) => purgeKind(orgId, kind));
  await withOrg(orgId, removeOldAutosaves);
  await withOrg(orgId, removeOldDownloads);
};
