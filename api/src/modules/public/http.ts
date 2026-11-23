import { verifyCustomerToken, verifyPortalToken } from '@erxes/plugin-sdk';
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
import { publicPosts } from './posts.ts';
import { publicProducts } from './products.ts';
import type { Site } from './site.ts';
import { publicStructure } from './structure.ts';
import { publicWrites } from './writes.ts';

export const websiteRouter = {
  ...publicPosts,
  ...publicProducts,
  ...publicStructure,
  ...publicWrites,
  subscriptions: publicSubscriptions,
};

const fail = (res: Response, status: 401 | 403, message: string) => {
  res.status(status).json({ code: status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN', status, message });
};

/**
 * The website a portal token opens: core signed the token for one of the portal's customer keys,
 * and the website runs that portal. Its web addresses check a customer's token.
 */
const siteOf = async (token: string) => {
  const portal = await verifyPortalToken(token, { coreUrl: config.coreUrl }).catch(() => null);

  if (!portal) return null;

  const [row] = await withOrg(portal.orgId, (tx) =>
    tx
      .select({ websiteId: websites.id, access: websites.portalAccess, origins: websites.origins })
      .from(websites)
      .where(eq(websites.portalId, portal.portalId)),
  );

  return row ? { orgId: portal.orgId, portalId: portal.portalId, ...row } : null;
};

type Found = NonNullable<Awaited<ReturnType<typeof siteOf>>>;

/**
 * A customer token is optional, but must be valid and from a sign-in to the token's portal, in
 * its organisation: a customer of another portal opens nothing here.
 */
const customerOf = async (authorization: string, found: Found) => {
  const customer = await verifyCustomerToken(authorization, { coreUrl: config.coreUrl }).catch(
    () => null,
  );

  return customer?.orgId === found.orgId && customer.portalId === found.portalId ? customer : null;
};

/** A browser sends a customer's token only from one of the website's web addresses. */
const fromWebsite = (req: Request, found: Found) => {
  const origin = req.header('origin');

  return !origin || found.origins.includes(origin.toLowerCase());
};

const sites = new WeakMap<Request, Site>();

const portalToken = async (req: Request, res: Response, next: NextFunction) => {
  const token = req.header('x-portal-token');
  const found = token ? await siteOf(token) : null;

  if (!found) return fail(res, 401, token ? 'Invalid portal token' : 'Portal token required');

  const { authorization } = req.headers;

  if (authorization && !fromWebsite(req, found)) {
    return fail(res, 403, "Sign in from one of the website's web addresses");
  }

  const customer = authorization ? await customerOf(authorization, found) : null;

  if (authorization && !customer) return fail(res, 401, 'Sign in again');

  sites.set(req, {
    orgId: found.orgId,
    websiteId: found.websiteId,
    access: found.access,
    customer,
  });
  next();
};

/** Per website: its server sends every visitor's requests from one address. */
const limit = (perMinute: number) =>
  rateLimit({
    windowMs: 60_000,
    limit: perMinute,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => sites.get(req)?.websiteId ?? 'unknown',
    validate: { keyGeneratorIpFallback: false },
    message: {
      code: 'RATE_LIMITED',
      status: 429,
      message: 'Too many requests, try again in a minute',
    },
  });

const logFailure = (error: unknown) => {
  if (!(error instanceof ORPCError) || error.status >= 500) logger.error(error);
};

/**
 * `/public/v1`: what a website calls with its portal's token (`X-Portal-Token`), which its server
 * gets from core for a customer key. Published content is public, so any origin may read; adding
 * content needs the website's portal access set to write. A customer's token comes only from the
 * website's web addresses (or with no origin, from an app or a server).
 */
export const websiteApi = () => {
  const router = express.Router();
  const handler = new OpenAPIHandler(websiteRouter, { interceptors: [onError(logFailure)] });

  router.use(
    cors({
      origin: true,
      maxAge: 600,
      allowedHeaders: ['x-portal-token', 'authorization', 'content-type'],
    }),
  );
  router.use(portalToken);
  router.use(limit(1200));
  router.post(
    ['/posts', '/categories', '/tags', '/pages', '/menus', '/post-types', '/field-groups'],
    limit(120),
  );
  router.patch('/*splat', limit(120));
  router.put('/*splat', limit(120));
  router.delete('/*splat', limit(120));
  router.use(async (req, res, next) => {
    const site = sites.get(req);

    if (!site) return fail(res, 401, 'Portal token required');

    const { matched } = await handler.handle(req, res, { prefix: '/public/v1', context: { site } });

    if (!matched) next();
  });

  return router;
};
