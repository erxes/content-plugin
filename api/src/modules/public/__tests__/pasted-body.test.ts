import type * as Sdk from '@erxes/plugin-sdk';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import type * as CoreModule from '#/core.ts';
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

const setup = async (portalAccess: 'read' | 'write' = 'read') => {
  const orgId = newOrg();
  const admin = clientAs(orgId);
  const site = await admin.websites.create({ name: 'Blog', languages: ['en', 'mn'], portalAccess });
  const token = await portalTokenOf(orgId, site.id);

  return { admin, site, token };
};

// What Word and PDFs leave in pasted text: U+FFFC where an image was, U+FFFD and a control
// character, which browsers draw as boxes.
const OBJ = '\uFFFC';
const pasted = `<ul><li>Survey data</li></ul><p>${OBJ}</p><p class="x"> <span>${OBJ}</span><br></p><p>Interested suppliers${OBJ} are\uFFFD invited\u0007</p><p></p>`;
const clean = '<ul><li>Survey data</li></ul><p>Interested suppliers are invited</p><p></p>';

describe('a pasted body', () => {
  it('saves without the box characters or the paragraphs that held only them', async () => {
    const { admin, site, token } = await setup();

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'EOI',
      status: 'published',
      content: pasted,
      translations: [{ language: 'mn', title: 'Урилга', content: pasted }],
    });

    expect(post.content).toBe(clean);
    await expect(call(token, `/posts/${post.id}`)).resolves.toMatchObject({
      body: { content: clean },
    });
    await expect(call(token, `/posts/${post.id}?language=mn`)).resolves.toMatchObject({
      body: { content: clean },
    });

    await admin.posts.update({ id: post.id, content: `<p>Again${OBJ}</p>` });
    await expect(call(token, `/posts/${post.id}`)).resolves.toMatchObject({
      body: { content: '<p>Again</p>' },
    });
  });

  it('cleans a page body the same way', async () => {
    const { admin, site, token } = await setup();

    await admin.pages.create({
      websiteId: site.id,
      name: 'Tender',
      slug: 'tender',
      status: 'published',
      content: pasted,
    });

    await expect(call(token, '/pages/tender')).resolves.toMatchObject({
      body: { content: clean },
    });
  });
});
