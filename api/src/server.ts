import { bearerOf, verifyPluginSession } from '@erxes/plugin-sdk';
import { withContentRights } from '#/modules/team/rights.ts';
import { pluginOpenApi, pluginRestHandler } from '@erxes/plugin-sdk/openapi';
import { onError, ORPCError } from '@orpc/server';
import { RPCHandler } from '@orpc/server/node';
import cors from 'cors';
import express from 'express';
import { pinoHttp } from 'pino-http';
import { config, PLUGIN } from '#/config.ts';
import { manifest } from '#/core.ts';
import { coreEvent, coreJob } from '#/deliveries.ts';
import { logger } from '#/logger.ts';
import { ZIP_PATH } from '#/modules/files/downloads.ts';
import { sendZip } from '#/modules/files/zip.ts';
import { bannerClickPaths, bannerClicksRouter } from '#/modules/public/banner-clicks.ts';
import { filesPaths, filesRouter } from '#/modules/public/files.ts';
import { websiteApi, websiteRouter } from '#/modules/public/http.ts';
import { router } from '#/router.ts';

const logFailure = (error: unknown) => {
  if (!(error instanceof ORPCError) || error.status >= 500) logger.error(error);
};

// The same procedures twice: RPC for the plugin UI, REST (documented below) for scripts.
const rpc = new RPCHandler(router, { interceptors: [onError(logFailure)] });
const rest = pluginRestHandler(router, { interceptors: [onError(logFailure)] });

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

/** `/portal/v1`, outside `api.url`: the portal's token, and a signed-in customer's token if any. */
const portalDoc = pluginOpenApi(websiteRouter, {
  plugin: PLUGIN,
  audience: 'portal',
  title: `${manifest.title} portal API`,
  version: manifest.version,
  description:
    "What a website's web and mobile apps (publishable key) and its server (secret key) call with the portal's token, from a portal key made in core (docs/public-api.md). Files of published content open with no token at `/public/files`.",
  server: config.publicUrl,
  prefix: '/portal/v1',
}).then((doc) => ({ ...doc, paths: { ...doc.paths, ...filesPaths, ...bannerClickPaths } }));

/**
 * The member behind a request from the plugin UI, with what content's own roles let them do, or
 * null without a valid session token.
 */
const memberOf = async (authorization: string | undefined) => {
  const token = bearerOf(authorization);

  if (!token) return null;

  const member = await verifyPluginSession(token, {
    coreUrl: config.coreUrl,
    plugin: PLUGIN,
  }).catch(() => null);

  return member && withContentRights(member);
};

export const createApp = () => {
  const app = express();

  app.disable('x-powered-by');
  // Behind core's or the host's proxy: req.ip is the visitor's, for the portal API's limits.
  app.set('trust proxy', 'loopback, linklocal, uniquelocal');
  app.use(pinoHttp({ logger }));
  // The plugin UI calls this API from web, at whatever address the organisation
  // uses (acme.app.erxes.io, its own domain). Any origin may: access is the
  // Bearer session token core issues, never a cookie, so CORS guards nothing here.
  // /portal and /public keep their own CORS rules.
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

  app.get('/api/openapi/portal.json', async (_req, res) => {
    res.json(await portalDoc);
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

  // A ZIP of library files. No session token, which a plain download can't send: the link's own.
  app.get(ZIP_PATH, sendZip);

  // Core's jobs and events (`deliveries.ts`); the token signs the raw body, so it stays text.
  app.post('/api/jobs/:name', express.text({ type: '*/*' }), coreJob);
  app.post('/api/events', express.text({ type: '*/*', limit: '1mb' }), coreEvent);

  // The website's portal API, for its apps and server; its old address while they move.
  app.use('/portal/v1', websiteApi('/portal/v1'));
  app.use('/public/v1', websiteApi('/public/v1'));
  // Files of published content: no token.
  app.use('/public/files', filesRouter());
  // A banner's link: counts the click, then redirects. No token.
  app.use('/public/banners', bannerClicksRouter());

  if (config.uiDir) app.use('/ui', express.static(config.uiDir));

  return app;
};

/**
 * How long an idle connection stays open. A client that reuses one just as the server closes it
 * gets ECONNRESET, so the server waits longer than its clients and proxies keep theirs (load
 * balancers' 60 s) and they close first. Node's 5 s lost that race to the e2e specs' requests.
 */
const KEEP_ALIVE_MS = 65_000;

/** The API on `port`, as main starts it. */
export const listen = (port: number, onListening: () => void) => {
  const server = createApp().listen(port, onListening);

  server.keepAliveTimeout = KEEP_ALIVE_MS;

  return server;
};
