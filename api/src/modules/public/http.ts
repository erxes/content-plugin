import { verifyCustomerToken } from '@erxes/plugin-sdk';
import { OpenAPIHandler } from '@orpc/openapi/node';
import { onError, ORPCError } from '@orpc/server';
import cors from 'cors';
import { eq } from 'drizzle-orm';
import express, { type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { config } from '#/config.ts';
import { withOrg } from '#/db/client.ts';
import { websiteKeys, websites } from '#/db/schema/websites.ts';
import { logger } from '#/logger.ts';
import { publicSubscriptions } from '../subscriptions/subscriptions.ts';
import { hashKey, orgOfKey } from '../websites/keys.ts';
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
 * The website a key opens: the key names its organisation, and its hash must be on file there.
 * Its core id and web addresses check a customer's token.
 */
const siteOf = async (key: string) => {
  const orgId = orgOfKey(key);

  if (!orgId) return null;

  const [row] = await withOrg(orgId, (tx) =>
    tx
      .select({
        websiteId: websiteKeys.websiteId,
        access: websiteKeys.access,
        coreWebsiteId: websites.coreWebsiteId,
        origins: websites.origins,
      })
      .from(websiteKeys)
      .innerJoin(websites, eq(websites.id, websiteKeys.websiteId))
      .where(eq(websiteKeys.keyHash, hashKey(key))),
  );

  return row ? { orgId, ...row } : null;
};

type Found = NonNullable<Awaited<ReturnType<typeof siteOf>>>;

/**
 * A customer token is optional, but must be valid and from a sign-in to the key's website, in
 * its organisation: a token for another website, or another plugin's, opens nothing here.
 */
const customerOf = async (authorization: string, found: Found) => {
  const customer = await verifyCustomerToken(authorization, { coreUrl: config.coreUrl }).catch(
    () => null,
  );

  return customer?.orgId === found.orgId && customer.websiteId === found.coreWebsiteId
    ? customer
    : null;
};

/** A browser sends a customer's token only from one of the website's web addresses. */
const fromWebsite = (req: Request, found: Found) => {
  const origin = req.header('origin');

  return !origin || found.origins.includes(origin.toLowerCase());
};

const sites = new WeakMap<Request, Site>();

const websiteKey = async (req: Request, res: Response, next: NextFunction) => {
  const key = req.header('x-api-key');
  const found = key ? await siteOf(key) : null;

  if (!found) return fail(res, 401, key ? 'Invalid API key' : 'API key required');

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
 * `/public/v1`: what a website calls with its API key. Published content is
 * public, so any origin may read with a read key; a write key belongs on the
 * website's server only. A customer's token comes only from the website's web
 * addresses (or with no origin, from an app or a server).
 */
export const websiteApi = () => {
  const router = express.Router();
  const handler = new OpenAPIHandler(websiteRouter, { interceptors: [onError(logFailure)] });

  router.use(
    cors({
      origin: true,
      maxAge: 600,
      allowedHeaders: ['x-api-key', 'authorization', 'content-type'],
    }),
  );
  router.use(websiteKey);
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

    if (!site) return fail(res, 401, 'API key required');

    const { matched } = await handler.handle(req, res, { prefix: '/public/v1', context: { site } });

    if (!matched) next();
  });

  return router;
};
