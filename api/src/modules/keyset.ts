import { CursorQuery, type PageInfo } from '@erxes/core-contract';
import { ORPCError } from '@orpc/server';
import { and, eq, sql, type SQL } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import type { Tx } from '#/db/client.ts';

export { CursorQuery };

/** Lists stop counting here, as core's do: past it the total reads "10,000+" (`totalCapped`). */
export const LIST_COUNT_CAP = 10_000;

export interface KeysetSource {
  table: PgTable;
  id: PgColumn;
  /** The column the list is sorted by, then by id. */
  sort: PgColumn;
  descending: boolean;
  /** Rows the list draws from; the cursor must be one of them. */
  scope: SQL | undefined;
}

type Fetch<Row> = (where: SQL | undefined, orderBy: SQL[], limit: number) => Promise<Row[]>;

type Side = 'after' | 'from' | 'before' | 'upTo';

/**
 * Rows on one side of the cursor row in the list's order: `after` it, `from` it on, `before` it,
 * `upTo` it. Its values are read from the table, so timestamps keep their full precision. A
 * non-null sort column compares as a row, which an index on (sort, id) answers; a nullable one
 * keeps its nulls at the list's end.
 */
const position = ({ table, id, sort, descending }: KeysetSource, cursor: string, side: Side) => {
  const later = side === 'after' || side === 'from';
  const beyond = later === descending ? '<' : '>';
  const operator = sql.raw(side === 'from' || side === 'upTo' ? `${beyond}=` : beyond);

  if (sort.notNull) {
    return sql`(${sort}, ${id}) ${operator} (select ${sort}, ${id} from ${table} where ${id} = ${cursor})`;
  }

  const anchorSort = sql`(select ${sort} from ${table} where ${id} = ${cursor})`;
  const idSide = sql`${id} ${operator} ${cursor}`;
  const nulls = later ? sql`${sort} is null` : sql`false`;
  const values = later ? sql`false` : sql`${sort} is not null`;

  return sql`(case when ${anchorSort} is null then (${sort} is null and ${idSide}) or ${values}
    else ${sort} ${sql.raw(beyond)} ${anchorSort} or (${sort} = ${anchorSort} and ${idSide}) or ${nulls} end)`;
};

/** How many rows match, counting no further than `LIST_COUNT_CAP`. */
const countOf = async (tx: Tx, table: PgTable, where: SQL | undefined) => {
  const matching = tx
    .select({ one: sql`1` })
    .from(table)
    .where(where)
    .limit(LIST_COUNT_CAP + 1)
    .as('matching');
  const [row] = await tx.select({ total: sql<number>`count(*)::int` }).from(matching);
  const total = row?.total ?? 0;

  return { totalCount: Math.min(total, LIST_COUNT_CAP), totalCapped: total > LIST_COUNT_CAP };
};

/**
 * One keyset page in core's shape (`cursorPageOf`): the cursor is a record id, `forward` walks on
 * in the list's order and `backward` back, `inclusive` keeps the cursor row. `filters` narrow the
 * scope; `fetch` runs the typed select with the page's condition, order and limit.
 */
export const keysetPage = async <Row extends { id: string }>(
  tx: Tx,
  source: KeysetSource,
  filters: SQL | undefined,
  query: CursorQuery,
  fetch: Fetch<Row>,
): Promise<{ data: Row[]; pageInfo: PageInfo; totalCount: number; totalCapped: boolean }> => {
  const { table, id, sort, descending, scope } = source;
  const where = and(scope, filters);
  const forward = query.direction === 'forward';
  const inclusive = query.cursorMode === 'inclusive';
  let cursor = query.cursor;

  if (cursor) {
    const [anchor] = await tx
      .select({ id })
      .from(table)
      .where(and(scope, eq(id, cursor)))
      .limit(1);

    // A list reopening at a remembered record that is gone starts from the top.
    if (!anchor && !inclusive) {
      throw new ORPCError('INVALID_CURSOR', {
        status: 400,
        message: 'The cursor record no longer exists',
      });
    }

    cursor = anchor ? cursor : undefined;
  }

  const pageSide: Side = forward ? (inclusive ? 'from' : 'after') : inclusive ? 'upTo' : 'before';
  const otherSide: Side = forward ? (inclusive ? 'before' : 'upTo') : inclusive ? 'after' : 'from';
  // Forward reads in the list's order, backward in reverse; nulls stay at the list's end.
  const direction = sql.raw(
    forward
      ? `${descending ? 'desc' : 'asc'} nulls last`
      : `${descending ? 'asc' : 'desc'} nulls first`,
  );
  const rows = await fetch(
    cursor ? and(where, position(source, cursor, pageSide)) : where,
    [sql`${sort} ${direction}`, sql`${id} ${direction}`],
    query.limit + 1,
  );
  const counted = await countOf(tx, table, where);
  const before = cursor
    ? await tx
        .select({ id })
        .from(table)
        .where(and(where, position(source, cursor, otherSide)))
        .limit(1)
    : [];
  const more = rows.length > query.limit;
  const page = rows.slice(0, query.limit);

  if (!forward) page.reverse();

  return {
    data: page,
    pageInfo: {
      hasNextPage: forward ? more : before.length > 0,
      hasPreviousPage: forward ? before.length > 0 : more,
      startCursor: page[0]?.id ?? null,
      endCursor: page.at(-1)?.id ?? null,
    },
    ...counted,
  };
};
