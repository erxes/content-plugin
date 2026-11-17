import { bearerOf, verifyPluginSession } from '@erxes/plugin-sdk';
import { pluginOpenApi } from '@erxes/plugin-sdk/openapi';
import { OpenAPIHandler } from '@orpc/openapi/node';
import { onError, ORPCError } from '@orpc/server';
import { RPCHandler } from '@orpc/server/node';
import cors from 'cors';
import express from 'express';
import { pinoHttp } from 'pino-http';
import { config, PLUGIN } from '#/config.ts';
import { manifest } from '#/core.ts';
import { coreEvent, coreJob } from '#/deliveries.ts';
import { logger } from '#/logger.ts';
import { filesPaths, filesRouter } from '#/modules/public/files.ts';
import { websiteApi, websiteRouter } from '#/modules/public/http.ts';
import { router } from '#/router.ts';

const logFailure = (error: unknown) => {
  if (!(error instanceof ORPCError) || error.status >= 500) logger.error(error);
};

// The same procedures twice: RPC for the plugin UI, REST (documented below) for scripts.
const rpc = new RPCHandler(router, { interceptors: [onError(logFailure)] });
const rest = new OpenAPIHandler(router, { interceptors: [onError(logFailure)] });

/** Settings › Developer › API reference in core shows them (the manifest's `api.docs`). */
const memberDoc = pluginOpenApi(router, {
  plugin: PLUGIN,
  audience: 'member',
  title: manifest.title,
  version: manifest.version,
  description: manifest.description,
  server: `${config.publicUrl}/api`,
  prefix: '/v1',
});

/** `/public/v1`, outside `api.url`: a website's key, and a signed-in customer's token if any. */
const websiteDoc = pluginOpenApi(websiteRouter, {
  plugin: PLUGIN,
  audience: 'website',
  title: `${manifest.title} website API`,
  version: manifest.version,
  description:
    'What a website calls with its API key (docs/public-api.md). Files of published content open with no key at `/public/files`.',
  server: config.publicUrl,
  prefix: '/public/v1',
}).then((doc) => ({ ...doc, paths: { ...doc.paths, ...filesPaths } }));

/** The member behind a request from the plugin UI, or null without a valid session token. */
const memberOf = async (authorization: string | undefined) => {
  const token = bearerOf(authorization);

  if (!token) return null;

  return verifyPluginSession(token, { coreUrl: config.coreUrl, plugin: PLUGIN }).catch(() => null);
};

export const createApp = () => {
  const app = express();

  app.disable('x-powered-by');
  // Behind core's gateway or a proxy on a private network: `req.ip` is the client's address from
  // X-Forwarded-For, as core's own limits read it.
  app.set('trust proxy', 'loopback, linklocal, uniquelocal');
  app.use(pinoHttp({ logger }));
  // The plugin UI calls this API from web, at whatever address the organisation
  // uses (acme.app.erxes.io, its own domain). Any origin may: access is the
  // Bearer session token core issues, never a cookie, so CORS guards nothing here.
  // /public and /customer keep their own CORS rules.
  // Core's API reference fetches /api/openapi/* and calls /api/v1 from the browser the same way.
  app.use(
    ['/api/rpc', '/api/v1', '/api/openapi', '/ui'],
    cors({ origin: true, credentials: false, maxAge: 600 }),
  );

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/openapi/member.json', async (_req, res) => {
    res.json(await memberDoc);
  });

  app.get('/api/openapi/website.json', async (_req, res) => {
    res.json(await websiteDoc);
  });

  // A 5-minute session token core issued for this member and plugin: erxes-ui's pluginFetch
  // adds it, and a script gets one from core with an API key.
  for (const [prefix, handler] of [
    ['/api/rpc', rpc],
    ['/api/v1', rest],
  ] as const) {
    app.use(prefix, async (req, res, next) => {
      const member = await memberOf(req.headers.authorization);

      if (!member) {
        res.status(401).json({ message: 'Send a session token for this plugin from core' });

        return;
      }

      const { matched } = await handler.handle(req, res, { prefix, context: { member } });

      if (!matched) next();
    });
  }

  // Core's jobs and events (`deliveries.ts`); the token signs the raw body, so it stays text.
  app.post('/api/jobs/:name', express.text({ type: '*/*' }), coreJob);
  app.post('/api/events', express.text({ type: '*/*', limit: '1mb' }), coreEvent);

  // A website's own server or pages, with the website's API key.
  app.use('/public/v1', websiteApi());
  app.use('/public/files', filesRouter());

  if (config.uiDir) app.use('/ui', express.static(config.uiDir));

  return app;
};
