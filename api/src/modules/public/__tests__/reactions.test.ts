import type * as Sdk from '@erxes/plugin-sdk';
import { z } from 'zod';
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
    server = createApp().listen(0, '127.0.0.1', () => resolve());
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

describe('reactions on the website API', () => {
  it('counts views and reactions', async () => {
    const { admin, site, token } = await setup();

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Liked',
      status: 'published',
      reactions: ['like'],
    });

    await call(token, `/posts/${post.id}/views`, { method: 'POST' });
    await expect(call(token, `/posts/${post.id}/views`, { method: 'POST' })).resolves.toMatchObject(
      {
        body: { viewCount: 2 },
      },
    );
    await expect(
      call(token, `/posts/${post.id}/reactions`, { method: 'POST', body: { reaction: 'like' } }),
    ).resolves.toMatchObject({ body: { reactionCounts: { like: 1 } } });
    await expect(
      call(token, `/posts/${post.id}/reactions`, { method: 'POST', body: { reaction: 'wow' } }),
    ).resolves.toMatchObject({ status: 400 });
    await expect(call(token, '/posts/most-viewed')).resolves.toMatchObject({
      body: [{ id: post.id }],
    });
  });

  it("takes the website's reactions on a post that sets none, and a post can turn them off", async () => {
    const { admin, site, token } = await setup();
    const like = { method: 'POST', body: { reaction: 'like', action: 'add' } };

    const [inherits, off, own] = await Promise.all(
      [undefined, [], ['wow' as const]].map((reactions, index) =>
        admin.posts.create({
          websiteId: site.id,
          title: `Post ${index}`,
          status: 'published',
          reactions,
        }),
      ),
    );

    if (!inherits || !off || !own) throw new Error('posts not created');

    expect(inherits.reactions).toBeNull();
    // The website takes none yet.
    await expect(call(token, `/posts/${inherits.id}`)).resolves.toMatchObject({
      body: { reactions: [] },
    });
    await expect(call(token, `/posts/${inherits.id}/reactions`, like)).resolves.toMatchObject({
      status: 400,
    });

    await admin.websites.update({ id: site.id, postReactions: ['like'] });

    await expect(call(token, `/posts/${inherits.id}`)).resolves.toMatchObject({
      body: { reactions: ['like'] },
    });
    await expect(call(token, `/posts/${inherits.id}/reactions`, like)).resolves.toMatchObject({
      status: 200,
      body: { reactionCounts: { like: 1 } },
    });
    await expect(call(token, `/posts/${off.id}`)).resolves.toMatchObject({
      body: { reactions: [] },
    });
    await expect(call(token, `/posts/${off.id}/reactions`, like)).resolves.toMatchObject({
      status: 400,
    });
    await expect(call(token, `/posts/${own.id}/reactions`, like)).resolves.toMatchObject({
      status: 400,
    });

    const listed = z
      .object({ posts: z.array(z.object({ id: z.string(), reactions: z.array(z.string()) })) })
      .parse((await call(token, '/posts')).body).posts;

    expect(Object.fromEntries(listed.map((post) => [post.id, post.reactions]))).toEqual({
      [inherits.id]: ['like'],
      [off.id]: [],
      [own.id]: ['wow'],
    });

    // Back to the website's: null.
    await admin.posts.update({ id: off.id, reactions: null });
    await expect(call(token, `/posts/${off.id}/reactions`, like)).resolves.toMatchObject({
      status: 200,
    });
  });
});
