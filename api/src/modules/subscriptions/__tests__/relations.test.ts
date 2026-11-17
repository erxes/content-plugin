import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vite-plus/test';
import { withOrg } from '#/db/client.ts';
import { categories } from '#/db/schema/posts.ts';
import { subscriptions } from '#/db/schema/subscriptions.ts';
import { websites } from '#/db/schema/websites.ts';
import { RELATIONS } from '#/relations.ts';
import { newOrg } from '#/test/clients.ts';

// Core's customer filter reads these views (the manifest's `relations`) and refuses one whose
// columns don't hold what the manifest says, as Postgres type categories: N, D, S, B.
const CATEGORY = { number: 'N', date: 'D', text: 'S', select: 'S', boolean: 'B' } as const;

const columnsOf = async (orgId: string, view: string) =>
  withOrg(orgId, async (tx) => {
    const { rows } = await tx.execute<{ name: string; category: string; granted: boolean }>(sql`
      select a.attname as name, t.typcategory as category,
        has_table_privilege('erxes_core_reader', c.oid, 'SELECT') as granted
      from pg_class c
      join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
      join pg_type t on t.oid = a.atttypid
      where c.relname = ${view} and c.relkind = 'v'`);

    return rows;
  });

const rowsOf = async (orgId: string, view: string) =>
  withOrg(orgId, async (tx) => {
    const { rows } = await tx.execute(sql`select * from ${sql.identifier(view)} order by 1, 2`);

    return rows;
  });

/** Bat follows the Blog website, and its News category by email. */
const seed = async (orgId: string) =>
  withOrg(orgId, async (tx) => {
    const [website] = await tx
      .insert(websites)
      .values({ orgId, name: 'Blog', createdBy: 'user' })
      .returning({ id: websites.id });

    const websiteId = website?.id ?? '';

    const [category] = await tx
      .insert(categories)
      .values({ orgId, websiteId, name: 'News', slug: 'news' })
      .returning({ id: categories.id });

    await tx.insert(subscriptions).values([
      { orgId, websiteId, customerId: 'bat' },
      { orgId, websiteId, customerId: 'bat', categoryId: category?.id, email: true },
    ]);
  });

describe('customer relations: the views core’s customer filter reads', () => {
  it('has record_id and each field as the manifest types it, granted to core', async () => {
    const orgId = newOrg();
    const found: Record<string, Record<string, string | boolean | undefined>> = {};
    const wanted: Record<string, Record<string, string | boolean>> = {};

    for (const relation of RELATIONS) {
      const columns = new Map(
        (await columnsOf(orgId, relation.view)).map((column) => [column.name, column]),
      );

      const keys = ['record_id', ...relation.fields.map((field) => field.key)];

      found[relation.view] = {
        granted: columns.get('record_id')?.granted,
        ...Object.fromEntries(keys.map((key) => [key, columns.get(key)?.category])),
      };
      wanted[relation.view] = {
        granted: true,
        record_id: 'S',
        ...Object.fromEntries(relation.fields.map((field) => [field.key, CATEGORY[field.type]])),
      };
    }

    expect(found).toEqual(wanted);
  });

  it('keeps to the customers’ follows in the organisation core filters', async () => {
    const orgId = newOrg();
    const other = newOrg();

    await seed(orgId);
    await seed(other);

    const follows = await rowsOf(orgId, 'content_customer_follows');

    expect(new Set(follows.map((row) => row.org_id))).toEqual(new Set([orgId]));
    expect(
      follows.map(({ record_id, website, category, whole_website, email }) => ({
        record_id,
        website,
        category,
        whole_website,
        email,
      })),
    ).toEqual(
      expect.arrayContaining([
        { record_id: 'bat', website: 'Blog', category: null, whole_website: true, email: false },
        { record_id: 'bat', website: 'Blog', category: 'News', whole_website: false, email: true },
      ]),
    );
    expect(follows).toHaveLength(2);
  });
});
