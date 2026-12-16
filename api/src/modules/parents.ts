import { ORPCError } from '@orpc/server';
import { and, eq, sql } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import { pages } from '#/db/schema/pages.ts';
import { type categories, tags } from '#/db/schema/posts.ts';
import { live } from './trash/live.ts';

/**
 * A category's, tag's or page's parent must be on the same website, out of the Trash, and must
 * not be the record or
 * one under it. `selfId` is the record a change moves; a new one has none under it.
 */
export const checkParent = async (
  tx: Tx,
  table: typeof categories | typeof tags | typeof pages,
  websiteId: string,
  parentId: string,
  selfId?: string,
) => {
  const noun = table === pages ? 'page' : table === tags ? 'tag' : 'category';

  const [parent] = await tx
    .select({ id: table.id })
    .from(table)
    .where(and(eq(table.id, parentId), eq(table.websiteId, websiteId), live(table)));

  if (!parent) {
    throw new ORPCError('BAD_REQUEST', { message: `The parent ${noun} is not on this website` });
  }

  if (!selfId) return;

  const { rows } = await tx.execute<{ id: string }>(sql`
    with recursive up as (
      select id, parent_id from ${table} where id = ${parentId}
      union all
      select t.id, t.parent_id from ${table} t join up on t.id = up.parent_id
    )
    select id from up where id = ${selfId} limit 1`);

  if (rows.length) {
    throw new ORPCError('BAD_REQUEST', { message: `A ${noun} cannot sit under itself` });
  }
};
