import {
  CUSTOMER_TOKEN_SCHEME,
  PLUGIN_SESSION_SCHEME,
  PORTAL_TOKEN_SCHEME,
} from '@erxes/core-contract';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { z } from 'zod';
import { config } from '#/config.ts';
import { request, Agent } from 'node:http';
import { listen } from '#/server.ts';

/** The parts of the OpenAPI document these tests read. */
const OpenApiDoc = z.object({
  info: z.object({ title: z.string() }),
  servers: z.array(z.object({ url: z.string() })),
  paths: z.record(z.string(), z.unknown()),
  security: z.array(z.record(z.string(), z.array(z.string()))),
});

/** Where core's UI runs; core's API reference fetches the document from there. */
const coreUiOrigin = 'https://acme.app.erxes.io';

let base = '';
let server: ReturnType<typeof listen>;

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server = listen(0, () => resolve());
  });

  const address = server.address();

  if (!address || typeof address === 'string') throw new Error('not listening on a port');

  base = `http://127.0.0.1:${address.port}`;
});

afterAll(() => {
  server.close();
});

/** A document, as core's API reference fetches it from web's origin. */
const docAt = async (path: string) => {
  const response = await fetch(`${base}/api/openapi/${path}`, {
    headers: { origin: coreUiOrigin },
  });

  expect(response.headers.get('access-control-allow-origin')).toBe(coreUiOrigin);

  return OpenApiDoc.parse(await response.json());
};

describe('server', () => {
  it('answers health checks', async () => {
    expect((await fetch(`${base}/health`)).status).toBe(200);
  });

  it('answers on a connection left idle past Node’s 5 s default', { timeout: 15_000 }, async () => {
    const agent = new Agent({ keepAlive: true, maxSockets: 1 });

    const health = async () =>
      new Promise<{ status: number | undefined; reused: boolean }>((resolve, reject) => {
        const call = request(`${base}/health`, { agent }, (response) => {
          response.resume();
          response.on('end', () =>
            resolve({ status: response.statusCode, reused: call.reusedSocket }),
          );
        });

        call.on('error', reject).end();
      });

    expect(await health()).toEqual({ status: 200, reused: false });
    await new Promise((resolve) => setTimeout(resolve, 6000));
    expect(await health()).toEqual({ status: 200, reused: true });
    agent.destroy();
  });

  it('refuses procedures without a valid session token', async () => {
    const url = `${base}/api/rpc/websites/list`;

    expect((await fetch(url, { method: 'POST' })).status).toBe(401);
    expect(
      (await fetch(url, { method: 'POST', headers: { authorization: 'Bearer forged' } })).status,
    ).toBe(401);
  });

  it('documents its procedures for members', async () => {
    const doc = await docAt('member.json');

    expect(doc.info.title).toBe('Content');
    expect(doc.servers).toEqual([{ url: `${config.publicUrl}/api` }]);
    expect(Object.keys(doc.paths)).toContain('/v1/websites/list');
    expect(doc.security).toEqual([{ [PLUGIN_SESSION_SCHEME]: [] }]);
  });

  it('documents /portal/v1 for portals, a portal token and an optional customer token', async () => {
    const doc = await docAt('portal.json');

    expect(doc.servers).toEqual([{ url: config.publicUrl }]);
    expect(Object.keys(doc.paths)).toContain('/portal/v1/posts');

    for (const path of ['/portal/v1/posts', '/portal/v1/posts/most-viewed']) {
      const { get } = z
        .object({ get: z.object({ parameters: z.array(z.object({ name: z.string() })) }) })
        .parse(doc.paths[path]);

      expect(get.parameters.map((parameter) => parameter.name)).toContain('summary');
    }

    expect(Object.keys(doc.paths).some((path) => path.startsWith('/public/v1'))).toBe(false);
    expect(doc.paths['/public/files/{orgId}/{fileId}']).toMatchObject({ get: { security: [] } });
    expect(doc.security).toEqual([
      { [PORTAL_TOKEN_SCHEME]: [] },
      { [PORTAL_TOKEN_SCHEME]: [], [CUSTOMER_TOKEN_SCHEME]: [] },
    ]);
  });

  it('serves no document at the old address', async () => {
    expect((await fetch(`${base}/api/openapi.json`)).status).toBe(404);
  });

  it('refuses REST calls without a valid session token', async () => {
    const url = `${base}/api/v1/websites/list`;

    expect((await fetch(url, { method: 'POST' })).status).toBe(401);
    expect(
      (await fetch(url, { method: 'POST', headers: { authorization: 'Bearer forged' } })).status,
    ).toBe(401);
  });

  it('lets web call it from any organisation address', async () => {
    const response = await fetch(`${base}/api/rpc/websites/list`, {
      method: 'OPTIONS',
      headers: {
        origin: 'https://acme.app.erxes.io',
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'authorization,content-type',
      },
    });

    expect(response.headers.get('access-control-allow-origin')).toBe('https://acme.app.erxes.io');
    expect(response.headers.get('access-control-allow-credentials')).toBeNull();
    expect(response.headers.get('access-control-allow-headers')).toContain('authorization');
  });
});
