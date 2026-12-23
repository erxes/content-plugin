import { readFileSync } from 'node:fs';
import type * as Sdk from '@erxes/plugin-sdk';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import type * as CoreModule from '#/core.ts';
import { db, withOrg } from '#/db/client.ts';
import { posts } from '#/db/schema/posts.ts';
import { createApp } from '#/server.ts';
import { clientAs, newOrg, portalTokenOf } from '#/test/clients.ts';

vi.mock('#/core.ts', async (importOriginal) => {
  const { portalsStandIn } = await import('#/test/portals.ts');

  return {
    ...(await importOriginal<typeof CoreModule>()),
    core: { forOrg: () => ({ portals: portalsStandIn }) },
  };
});

vi.mock('@erxes/plugin-sdk', async (importOriginal) =>
  (await import('#/test/portals.ts')).sdkStandIn(await importOriginal<typeof Sdk>()),
);

let base = '';
let server: ReturnType<ReturnType<typeof createApp>['listen']>;

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server = createApp().listen(0, () => resolve());
  });

  const address = server.address();

  if (!address || typeof address === 'string') throw new Error('not listening on a port');

  base = `http://127.0.0.1:${address.port}/portal/v1`;
});

afterAll(() => {
  server.close();
});

const call = async (
  token: string,
  path: string,
  init: { method?: string; body?: unknown } = {},
) => {
  const response = await fetch(`${base}${path}`, {
    method: init.method ?? 'GET',
    headers: { 'x-portal-token': token, 'content-type': 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

  return { status: response.status, body: await response.json() };
};

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId);
  const site = await admin.websites.create({ name: 'Blog', languages: ['en', 'mn'] });
  const token = await portalTokenOf(orgId, site.id);

  return { orgId, admin, site, token };
};

// U+FFFC is what the editor writes into an empty paragraph and what Word and PDFs leave where an
// image was; browsers draw it, U+FFFD and control characters as boxes.
const OBJ = '\uFFFC';
const NBSP = '\u00A0';
const blankLine = `<p>Survey data</p><p>${OBJ}</p><p>Interested suppliers</p>`;
const pasted = `<ul><li>Survey</li></ul><p class="x"> <span>${OBJ}</span><br></p><p>Suppliers${OBJ} are\uFFFD invited\u0007</p><p></p>`;

describe('a saved body', () => {
  it('keeps a blank line from the editor as a blank line, without the box', async () => {
    const { admin, site, token } = await setup();

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'EOI',
      status: 'published',
      content: blankLine,
      translations: [{ language: 'mn', title: 'Урилга', content: blankLine }],
    });

    const clean = '<p>Survey data</p><p><br></p><p>Interested suppliers</p>';

    expect(post.content).toBe(clean);
    await expect(call(token, `/posts/${post.id}`)).resolves.toMatchObject({
      body: { content: clean, excerpt: 'Survey data Interested suppliers' },
    });
    await expect(call(token, `/posts/${post.id}?language=mn`)).resolves.toMatchObject({
      body: { content: clean },
    });
  });

  it('drops what a paste leaves, in posts, excerpts and pages', async () => {
    const { admin, site, token } = await setup();

    const clean =
      '<ul><li>Survey</li></ul><p class="x"><br></p><p>Suppliers are invited</p><p></p>';

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'EOI',
      status: 'published',
      content: pasted,
      excerpt: `Suppliers${OBJ} are invited`,
    });

    await expect(call(token, `/posts/${post.id}`)).resolves.toMatchObject({
      body: { content: clean, excerpt: 'Suppliers are invited' },
    });

    await admin.posts.update({ id: post.id, content: `<p>Again${OBJ}</p>` });
    await expect(call(token, `/posts/${post.id}`)).resolves.toMatchObject({
      body: { content: '<p>Again</p>' },
    });

    await admin.pages.create({
      websiteId: site.id,
      name: 'Tender',
      slug: 'tender',
      status: 'published',
      content: pasted,
    });
    await expect(call(token, '/pages/tender')).resolves.toMatchObject({ body: { content: clean } });
  });

  it('cleans a long run of boxes without stalling', async () => {
    const { admin, site } = await setup();
    const started = performance.now();

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Long',
      content: `<p>${OBJ.repeat(200_000)}`.repeat(5),
    });

    expect(post.content).toBe('<p>'.repeat(5));
    expect(performance.now() - started).toBeLessThan(5000);
  });

  it('saves tags left open without stalling', async () => {
    const { admin, site } = await setup();
    const unclosed = `${'<p '.repeat(80_000)}<p>${OBJ}${'<span '.repeat(80_000)}`;
    const started = performance.now();

    await admin.posts.create({ websiteId: site.id, title: 'Unclosed', content: unclosed });

    expect(performance.now() - started).toBeLessThan(5000);
  });
});

describe('migration 0042', () => {
  const bodies = [
    blankLine,
    pasted,
    `<p>${NBSP}${OBJ}</p>`,
    `<div><span>${OBJ}</span></div><p>${NBSP}kept${NBSP}</p>`,
    `<p>Plain</p><p></p><p><br></p>`,
  ];

  it('leaves stored bodies and excerpts as a save would', async () => {
    const { orgId, admin, site } = await setup();

    type Post = Awaited<ReturnType<typeof admin.posts.create>>;

    const saved: Post[] = [];
    const stored: Post[] = [];

    for (const body of bodies) {
      saved.push(
        await admin.posts.create({
          websiteId: site.id,
          title: 'Saved',
          content: body,
          excerpt: `a${OBJ}b`,
        }),
      );
      stored.push(await admin.posts.create({ websiteId: site.id, title: 'Stored' }));
    }

    // Rows as they were stored before this change, with the boxes in them.
    await withOrg(orgId, async (tx) => {
      for (const [index, post] of stored.entries()) {
        await tx
          .update(posts)
          .set({ content: bodies[index], excerpt: `a${OBJ}b` })
          .where(eq(posts.id, post.id));
      }
    });

    const migration = readFileSync(
      new URL('../../../../drizzle/0042_clean_box_characters.sql', import.meta.url),
      'utf8',
    );

    for (const statement of migration.split('--> statement-breakpoint')) {
      await db.execute(sql.raw(statement));
    }

    for (const [index, post] of stored.entries()) {
      await expect(admin.posts.get({ id: post.id })).resolves.toMatchObject({
        post: {
          content: saved[index]?.content,
          excerpt: 'ab',
        },
      });
    }
  });
});
