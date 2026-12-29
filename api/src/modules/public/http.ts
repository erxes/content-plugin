import { PortalRequestError, verifyPortalRequest } from '@erxes/plugin-sdk';
import { OpenAPIHandler } from '@orpc/openapi/node';
import { onError, ORPCError } from '@orpc/server';
import cors from 'cors';
import { eq } from 'drizzle-orm';
import express, { type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { config } from '#/config.ts';
import { withOrg } from '#/db/client.ts';
import { websites } from '#/db/schema/websites.ts';
import { logger } from '#/logger.ts';
import { publicSubscriptions } from '../subscriptions/subscriptions.ts';
import { publicBanners } from './banners.ts';
import { publicComments } from './comments.ts';
import { publicPosts } from './posts.ts';
import { publicPreview } from './preview.ts';
import { publicProducts } from './products.ts';
import { publicRedirects } from './redirects.ts';
import type { Site } from './site.ts';
import { portalRead } from './read-limit.ts';
import { publicStructure } from './structure.ts';
import { publicWrites } from './writes.ts';

export const websiteRouter = {
  ...publicPosts,
  ...publicPreview,
  ...publicBanners,
  ...publicComments,
  ...publicRedirects,
  ...publicProducts,
  ...publicStructure,
  ...publicWrites,
  subscriptions: publicSubscriptions,
};

const fail = (res: Response, status: 401 | 403, message: string) => {
  res.status(status).json({ code: status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN', status, message });
};

/** The website that runs this portal, with what its portal may do. */
const websiteOf = async (orgId: string, portalId: string) => {
  const [row] = await withOrg(orgId, (tx) =>
    tx
      .select({
        websiteId: websites.id,
        access: websites.portalAccess,
        enabled: websites.portalApiEnabled,
      })
      .from(websites)
      .where(eq(websites.portalId, portalId)),
  );

  return row ?? null;
};

const sites = new WeakMap<Request, Site>();

/**
 * Whom each call is limited as, per website, and whether that is one person (a quarter of a
 * server's limit): a signed-in customer by their id, since a mobile carrier puts many customers
 * on one address; anyone else as `verifyPortalRequest`'s `visitor`.
 */
const visitors = new WeakMap<Request, { id: string; person: boolean }>();

/**
 * The portal token names the portal, and so its website; a customer token with it must be for
 * that portal, and a browser must hold a publishable key's token from its own address. Core's
 * agent may send its customer token alone.
 */
const portalCall = async (req: Request, res: Response, next: NextFunction) => {
  let call;

  try {
    call = await verifyPortalRequest(
      {
        portalToken: req.header('x-portal-token'),
        authorization: req.header('authorization'),
        origin: req.header('origin'),
        ip: req.ip,
        visitorIp: req.header('x-visitor-ip'),
      },
      { coreUrl: config.coreUrl },
    );
  } catch (error) {
    if (!(error instanceof PortalRequestError)) return next(error);

    return res
      .status(error.status)
      .json({ code: error.code, status: error.status, message: error.message });
  }

  const lookup = () => websiteOf(call.orgId, call.portalId);
  let found;

  try {
    found = await (req.method === 'GET' || req.method === 'HEAD'
      ? portalRead(call.orgId, lookup)
      : lookup());
  } catch (error) {
    if (!(error instanceof ORPCError) || error.status !== 429) throw error;

    return res.status(429).json({ code: 'TOO_MANY_REQUESTS', status: 429, message: error.message });
  }

  if (!found) return fail(res, 401, 'Invalid portal token');

  if (!found.enabled) return fail(res, 403, 'The website API is off for this website');

  sites.set(req, {
    orgId: call.orgId,
    websiteId: found.websiteId,
    access: found.access,
    keyKind: call.key?.kind ?? null,
    customer: call.customer,
  });
  visitors.set(
    req,
    call.customer
      ? { id: `${found.websiteId}:customer:${call.customer.customerId}`, person: true }
      : { id: `${found.websiteId}:${call.visitor}`, person: call.visitor.startsWith('ip:') },
  );
  next();
};

/**
 * Per visitor of each website, at a quarter of a server's limit for one person: a signed-in
 * customer, else a publishable key's caller by address; a server by the visitor it names in
 * `X-Visitor-Ip`, or as one caller.
 */
const limit = (perMinute: number) =>
  rateLimit({
    windowMs: 60_000,
    limit: (req) => (visitors.get(req)?.person ? Math.ceil(perMinute / 4) : perMinute),
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => visitors.get(req)?.id ?? 'unknown',
    validate: { keyGeneratorIpFallback: false },
    message: {
      code: 'RATE_LIMITED',
      status: 429,
      message: 'Too many requests, try again in a minute',
    },
  });

/** One set of limits for `/portal/v1` and its old address. */
const limits = { all: limit(1200), changes: limit(120), comments: limit(20) };

const ADDS = ['/posts', '/categories', '/tags', '/pages', '/menus', '/post-types', '/field-groups'];

const logFailure = (error: unknown) => {
  if (!(error instanceof ORPCError) || error.status >= 500) logger.error(error);
};

/**
 * The website's portal API at `prefix`: `/portal/v1`, which web and mobile apps call with a
 * publishable key's token and servers with a secret key's, and `/public/v1`, its address before
 * 2026-11-23, kept while websites move. Any page may call (CORS without cookies: the token
 * decides, `verifyPortalRequest`). Adding content needs the website's portal access set to write.
 */
export const websiteApi = (prefix: '/portal/v1' | '/public/v1') => {
  const router = express.Router();
  const handler = new OpenAPIHandler(websiteRouter, { interceptors: [onError(logFailure)] });

  router.use(
    cors({
      origin: true,
      maxAge: 600,
      allowedHeaders: ['x-portal-token', 'authorization', 'content-type'],
    }),
  );
  router.use(portalCall);
  router.use(limits.all);
  router.post(ADDS, limits.changes);
  router.post('/posts/:id/comments', limits.comments);
  router.patch('/*splat', limits.changes);
  router.put('/*splat', limits.changes);
  router.delete('/*splat', limits.changes);
  router.use(async (req, res, next) => {
    const site = sites.get(req);

    if (!site) return fail(res, 401, 'Portal token required');

    const { matched } = await handler.handle(req, res, { prefix, context: { site } });

    if (!matched) next();
  });

  return router;
};
