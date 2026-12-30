import { ORPCError } from '@orpc/server';
import { and, eq, sql } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import type { fileFolders } from '#/db/schema/files.ts';
import { pages } from '#/db/schema/pages.ts';
import { categories, tags } from '#/db/schema/posts.ts';
import { live } from './trash/live.ts';

type Nested = typeof categories | typeof tags | typeof pages | typeof fileFolders;

const nounOf = (table: Nested) => {
  if (table === pages) return 'page';

  if (table === tags) return 'tag';

  return table === categories ? 'category' : 'folder';
};

/**
 * A category's, tag's, page's or folder's parent must be on the same website, out of the Trash,
 * and must not be the record or one under it. `selfId` is the record a change moves; a new one has none under it.
 */
export const checkParent = async (
  tx: Tx,
  table: Nested,
  websiteId: string,
  parentId: string,
  selfId?: string,
) => {
  const noun = nounOf(table);

  const [parent] = await tx
    .select({ id: table.id })
    .from(table)
    .where(
      and(
        eq(table.id, parentId),
        eq(table.websiteId, websiteId),
        'deletedAt' in table ? live(table) : undefined,
      ),
    );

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
