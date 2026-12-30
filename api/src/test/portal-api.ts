import { afterAll, beforeAll } from 'vite-plus/test';
import { createApp } from '#/server.ts';
import { clientAs, newOrg, portalTokenOf } from './clients.ts';

interface Init {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

/** The website API over HTTP for the tests of a file: `call(token, '/posts')`. */
export const portalApi = () => {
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

  return async (token: string, path: string, init: Init = {}) => {
    const response = await fetch(`${base}${path}`, {
      method: init.method ?? 'GET',
      headers: { 'x-portal-token': token, 'content-type': 'application/json', ...init.headers },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });

    const body: unknown = await response.json();

    return { status: response.status, body };
  };
};

/** A website in English and Mongolian on a portal its server may write through. */
export const siteOnPortal = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'ann' });

  const site = await admin.websites.create({
    name: 'Blog',
    languages: ['en', 'mn'],
    portalAccess: 'write',
  });

  return { orgId, admin, site, token: await portalTokenOf(orgId, site.id) };
};
