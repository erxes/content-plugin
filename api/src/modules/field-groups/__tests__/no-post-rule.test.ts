import { readFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vite-plus/test';
import { db, withOrg } from '#/db/client.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

const is = (param: string, value: string) => ({ param, operator: 'is', value });

const isNot = (param: string, value: string) => ({ param, operator: 'isNot', value });

describe('migration 0044', () => {
  it('takes the rules that name one post out of every field group', async () => {
    const orgId = newOrg();
    const admin = clientAs(orgId);
    const { id: websiteId } = await admin.websites.create({ name: 'News' });

    const group = (code: string) =>
      admin.fieldGroups.create({
        websiteId,
        label: code,
        code,
        rules: [[{ param: 'postType', operator: 'is', value: 'post' }]],
      });

    // As 0043 and the old rule builder stored them, before posts left the rules.
    const stored = {
      mixed: [
        [is('post', 'p1')],
        [is('postType', 'post'), is('post', 'p2')],
        [is('postType', 'event'), isNot('post', 'p3')],
        [isNot('post', 'p4')],
        [is('page', 'pg1')],
      ],
      posts: [[is('post', 'p1')], [is('post', 'p2')]],
      plain: [[is('postType', 'post')], [is('category', 'c1'), isNot('categoryParent', 'c2')]],
    };

    const ids: Record<string, string> = {};

    for (const code of Object.keys(stored)) ids[code] = (await group(code)).id;

    await withOrg(orgId, async (tx) => {
      for (const [code, rules] of Object.entries(stored)) {
        await tx.execute(
          sql`update content_field_groups set rules = ${JSON.stringify(rules)}::jsonb where id = ${ids[code]}`,
        );
      }
    });

    const migration = readFileSync(
      new URL('../../../../drizzle/0044_no_post_rule.sql', import.meta.url),
      'utf8',
    );

    for (const statement of migration.split('--> statement-breakpoint')) {
      await db.execute(sql.raw(statement));
    }

    const rulesOf = async (code: string) =>
      (await admin.fieldGroups.get({ id: ids[code] ?? '' })).rules;

    await expect(rulesOf('mixed')).resolves.toEqual([
      [is('postType', 'event')],
      [is('page', 'pg1')],
    ]);
    await expect(rulesOf('posts')).resolves.toEqual([]);
    await expect(rulesOf('plain')).resolves.toEqual(stored.plain);
    await expect(admin.fieldGroups.list({ websiteId, postType: 'event' })).resolves.toEqual([
      expect.objectContaining({ code: 'mixed' }),
    ]);
  });
});
