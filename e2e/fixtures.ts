import { AxeBuilder } from '@axe-core/playwright';
import type { Client } from '@content/api';
import { CORE_API_PREFIX, coreContract } from '@erxes/core-contract';
import { createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import type { ContractRouterClient } from '@orpc/contract';
import { OpenAPILink } from '@orpc/openapi-client/fetch';
import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { serveGoogleFonts } from './fonts.ts';

export const OWNER_STATE = resolve(import.meta.dirname, 'test-results/.auth/owner.json');

/** Where this host reaches the plugin: `pluginURL` in playwright.config.ts. */
export interface PluginOptions {
  pluginURL: string;
}

/** Playwright's request context as `fetch`, so calls share the page's session cookie. */
const fetchWith =
  (request: APIRequestContext, headers: Record<string, string>) =>
  async (url: string, init: { method: string; headers: Headers; body?: ArrayBuffer }) => {
    const response = await request.fetch(url, {
      method: init.method,
      headers: { ...Object.fromEntries(init.headers), ...headers },
      data: init.body ? Buffer.from(init.body) : undefined,
    });

    // A 204 must have no body at all, not an empty one.
    const body = await response.text();

    return new Response(body || null, { status: response.status(), headers: response.headers() });
  };

/**
 * Core's typed client. Writes carry the header browsers send, which core's CSRF check reads.
 */
export const coreClient = (request: APIRequestContext, baseURL: string | undefined) => {
  const send = fetchWith(request, { 'sec-fetch-site': 'same-origin' });

  const client: ContractRouterClient<typeof coreContract> = createORPCClient(
    new OpenAPILink(coreContract, {
      url: `${baseURL ?? ''}${CORE_API_PREFIX}`,
      fetch: async (call) =>
        send(call.url, {
          method: call.method,
          headers: call.headers,
          body: call.body ? await call.arrayBuffer() : undefined,
        }),
    }),
  );

  return client;
};

/**
 * The plugin's typed client as the signed-in member: core issues the session token,
 * as it does for the plugin's UI.
 */
export const pluginClient = async (
  request: APIRequestContext,
  baseURL: string | undefined,
  pluginURL: string,
) => {
  const { token } = await coreClient(request, baseURL).plugins.session({ name: 'content' });
  const send = fetchWith(request, { authorization: `Bearer ${token}` });

  const client: Client = createORPCClient(
    new RPCLink({
      url: `${pluginURL}/api/rpc`,
      fetch: async (call) =>
        send(call.url, {
          method: call.method,
          headers: call.headers,
          body: call.method === 'GET' ? undefined : await call.arrayBuffer(),
        }),
    }),
  );

  return client;
};

/**
 * Waits for the page at rest: no skeleton left and no animation that ends still running
 * (spinners and pulses loop forever). A list's count arrives after its rows and can start a
 * fade of its own, so the page must stay at rest for a quarter second, not one frame.
 */
export const atRest = async (page: Page) => {
  await page.evaluate(() => delete document.documentElement.dataset.e2eRestSince);
  await page.waitForFunction(() => {
    const still =
      !document.querySelector('.animate-pulse') &&
      document
        .getAnimations()
        .every(
          (animation) =>
            animation.playState !== 'running' ||
            animation.effect?.getTiming().iterations === Infinity,
        );

    // Kept between polls on the page itself, where this function runs.
    const { dataset } = document.documentElement;

    if (!still) {
      delete dataset.e2eRestSince;

      return false;
    }

    dataset.e2eRestSince ??= String(performance.now());

    return performance.now() - Number(dataset.e2eRestSince) > 250;
  });
};

/**
 * Fails on serious or critical axe violations on the page at rest (colours mid-fade read
 * wrong), listing each rule with the elements that break it.
 */
export const expectAccessible = async (page: Page) => {
  await atRest(page);

  const { violations } = await new AxeBuilder({ page }).analyze();

  const blocking = violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map(
      (violation) =>
        `${violation.id} (${violation.impact}): ${violation.help}\n${violation.nodes
          .map((node) => `  ${node.target.join(' ')}\n    ${node.html.slice(0, 200)}`)
          .join('\n')}`,
    );

  expect(blocking, `axe on ${page.url()}`).toEqual([]);
};

/**
 * A website of the spec's own, on a new portal of its own unless `portal` is false; a company's
 * unless `kind` is `news`.
 */
export const newWebsite = async (
  content: Client,
  name: string,
  { portal = true, kind = 'site' }: { portal?: boolean; kind?: 'site' | 'news' } = {},
) => {
  const unique = `${name} ${crypto.randomUUID()}`;

  return {
    website: await content.websites.create({
      name: unique,
      kind,
      portal: portal ? { kind: 'new', name: unique, origins: [] } : undefined,
    }),
  };
};

/**
 * A token of the website's portal, as its server gets one: a portal key made in
 * Settings › API keys, traded at core.
 */
export const portalTokenOf = async (
  api: ReturnType<typeof coreClient>,
  content: Client,
  websiteId: string,
) => {
  const { portalId } = await content.websites.signIn({ id: websiteId });
  const { secret } = await api.portals.createKey({ id: portalId, name: 'e2e' });
  const { accessToken } = await api.portalAuth.token({ key: secret });

  return accessToken;
};

export const test = base.extend<
  { api: ReturnType<typeof coreClient>; content: Client; errors: string[]; fonts: void },
  PluginOptions
>({
  pluginURL: ['http://localhost:3399', { option: true, scope: 'worker' }],
  api: async ({ page, baseURL }, use) => {
    await use(coreClient(page.request, baseURL));
  },
  content: async ({ page, baseURL, pluginURL }, use) => {
    await use(await pluginClient(page.request, baseURL, pluginURL));
  },
  // Core's web loads its fonts from Google; the specs serve them, so no page waits on the internet.
  fonts: [
    async ({ context }, use) => {
      await serveGoogleFonts(context);
      await use();
    },
    { auto: true },
  ],
  // What the browser console would show: uncaught errors, console errors and warnings (React's
  // among them) and failed calls. Every spec ends clean or fails, whether it reads them or not.
  errors: [
    async ({ page }, use) => {
      const errors: string[] = [];

      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error' || message.type() === 'warning') {
          errors.push(`console ${message.type()}: ${message.text()}`);
        }
      });
      page.on('response', (response) => {
        if (response.status() >= 400) {
          errors.push(`${response.status()} ${response.request().method()} ${response.url()}`);
        }
      });
      page.on('requestfailed', (request) => {
        const reason = request.failure()?.errorText ?? '';

        // The browser drops calls still in flight when the page moves on; that is no failure.
        if (reason !== 'net::ERR_ABORTED') {
          errors.push(`failed ${request.method()} ${request.url()}: ${reason}`);
        }
      });
      await use(errors);
      expect(errors, 'the browser console').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
