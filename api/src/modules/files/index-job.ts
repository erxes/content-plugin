import { enqueueJob } from '@erxes/plugin-sdk';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { JOBS } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { fileScans, fileUses } from '#/db/schema/files.ts';
import { logger } from '#/logger.ts';
import { repeatWhile } from '#/sequence.ts';
import { addToLibrary, CORE_LIST_LIMIT, storedFiles } from './library.ts';

/** Rows read for files per transaction. */
const BATCH = 200;

/** Batches one run works through before it queues the next, so no run holds a worker for long. */
const ROUNDS = 25;

/** Reads the next rows saved before the library for the files they use; false once none are left. */
const scanBatch = (orgId: string) =>
  withOrg(orgId, async (tx) => {
    const [scan] = await tx.select().from(fileScans).limit(1).for('update', { skipLocked: true });

    if (!scan) return false;

    const table = `content_${scan.source}`;
    const websiteColumn = sql.identifier(scan.source === 'websites' ? 'id' : 'website_id');

    const { rows } = await tx.execute<{ lastId: string | null; read: number }>(sql`
      with batch as (
        select * from ${sql.identifier(table)}
        where ${websiteColumn} = ${scan.websiteId} and id > ${scan.afterId}
        order by id limit ${BATCH}
      )
      select max(id) as "lastId", count(content_index_files(${table}, to_jsonb(batch)))::int as "read"
      from batch
    `);

    const own = and(eq(fileScans.websiteId, scan.websiteId), eq(fileScans.source, scan.source));
    const [batch] = rows;

    if (batch?.lastId && batch.read === BATCH) {
      await tx.update(fileScans).set({ afterId: batch.lastId }).where(own);
    } else {
      await tx.delete(fileScans).where(own);
    }

    return true;
  });

/** Files that content of one website uses and no run has looked up in core yet. */
const unlisted = (orgId: string) =>
  withOrg(orgId, async (tx) => {
    const [first] = await tx
      .select({ websiteId: fileUses.websiteId })
      .from(fileUses)
      .where(sql`not ${fileUses.listed}`)
      .limit(1);

    if (!first) return null;

    const rows = await tx
      .selectDistinct({ fileId: fileUses.fileId })
      .from(fileUses)
      .where(and(eq(fileUses.websiteId, first.websiteId), sql`not ${fileUses.listed}`))
      .limit(CORE_LIST_LIMIT);

    return { websiteId: first.websiteId, fileIds: rows.map((row) => row.fileId) };
  });

/** Adds the next files content uses to its website's library; false once none are left. */
const listBatch = async (orgId: string) => {
  const next = await unlisted(orgId);

  if (!next) return false;

  const files = await storedFiles(orgId, next.fileIds);

  await withOrg(orgId, async (tx) => {
    const added = await addToLibrary(tx, next, files);

    // Also the ones core no longer has: asking again would find nothing.
    await tx
      .update(fileUses)
      .set({ listed: true })
      .where(and(eq(fileUses.websiteId, next.websiteId), inArray(fileUses.fileId, next.fileIds)));

    logger.info({ orgId, websiteId: next.websiteId, added: added.length }, 'files joined library');
  });

  return true;
};

/**
 * Fills the media libraries of an organisation's websites with the files their content uses:
 * first what was saved before there was a library, then what no member uploaded in the editors,
 * such as a script's or the website API's. What one run leaves, the next takes up at once.
 */
export const indexFiles = async (orgId: string) => {
  let more = false;

  const step = async () => {
    more = (await scanBatch(orgId)) || (await listBatch(orgId));

    return more;
  };

  await repeatWhile(ROUNDS, step);

  if (!more) return;

  await withOrg(orgId, (tx) => enqueueJob(tx, { orgId, name: JOBS.indexFiles }));
};
