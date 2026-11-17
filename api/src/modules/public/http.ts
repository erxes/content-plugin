import { verifyCustomerToken } from '@erxes/plugin-sdk';
import { OpenAPIHandler } from '@orpc/openapi/node';
import { onError, ORPCError } from '@orpc/server';
import cors from 'cors';
import { eq } from 'drizzle-orm';
import express, { type NextFunction, type Request, type Response } from 'express';
import { config } from '#/config.ts';
import { withOrg } from '#/db/client.ts';
import { websiteKeys } from '#/db/schema/websites.ts';
import { logger } from '#/logger.ts';
import { publicSubscriptions } from '../subscriptions/subscriptions.ts';
import { hashKey, orgOfKey } from '../websites/keys.ts';
import { publicPosts } from './posts.ts';
import { clientOf, limitPerClient } from './rate-limit.ts';
import type { Site } from './site.ts';
import { publicStructure } from './structure.ts';
import { publicWrites } from './writes.ts';

export const websiteRouter = {
  ...publicPosts,
  ...publicStructure,
  ...publicWrites,
  subscriptions: publicSubscriptions,
};

const fail = (res: Response, status: 401 | 403, message: string) => {
  res.status(status).json({ code: status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN', status, message });
};

/** The website a key opens: the key names its organisation, and its hash must be on file there. */
const siteOf = async (key: string) => {
  const orgId = orgOfKey(key);

  if (!orgId) return null;

  const [row] = await withOrg(orgId, (tx) =>
    tx
      .select({ websiteId: websiteKeys.websiteId, access: websiteKeys.access })
      .from(websiteKeys)
      .where(eq(websiteKeys.keyHash, hashKey(key))),
  );

  return row ? { orgId, ...row } : null;
};

/** A customer token is optional, but must be valid and for the key's organisation. */
const customerOf = async (authorization: string, orgId: string) => {
  const customer = await verifyCustomerToken(authorization, { coreUrl: config.coreUrl }).catch(
    () => null,
  );

  return customer?.orgId === orgId ? customer : null;
};

const sites = new WeakMap<Request, Site>();

const websiteKey = async (req: Request, res: Response, next: NextFunction) => {
  const key = req.header('x-api-key');
  const found = key ? await siteOf(key) : null;

  if (!found) return fail(res, 401, key ? 'Invalid API key' : 'API key required');

  const customer = req.headers.authorization
    ? await customerOf(req.headers.authorization, found.orgId)
    : null;

  if (req.headers.authorization && !customer) return fail(res, 401, 'Sign in again');

  sites.set(req, { ...found, customer });
  next();
};

/**
 * Per website and client address: a browser counts on its own, and a website's server, which
 * sends every visitor's requests from one address, counts as one client.
 */
const limit = (name: string, perMinute: number) =>
  limitPerClient(name, perMinute, (req) => {
    const site = sites.get(req);

    return site ? { orgId: site.orgId, client: `${site.websiteId}:${clientOf(req)}` } : null;
  });

const logFailure = (error: unknown) => {
  if (!(error instanceof ORPCError) || error.status >= 500) logger.error(error);
};

/**
 * `/public/v1`: what a website calls with its API key. Published content is
 * public, so any origin may read with a read key; a write key belongs on the
 * website's server only.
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
  router.use(limit('site-reads', 1200));
  const changes = limit('site-changes', 120);

  router.post(
    ['/posts', '/categories', '/tags', '/pages', '/menus', '/post-types', '/field-groups'],
    changes,
  );
  router.patch('/*splat', changes);
  router.put('/*splat', changes);
  router.delete('/*splat', changes);
  router.use(async (req, res, next) => {
    const site = sites.get(req);

    if (!site) return fail(res, 401, 'API key required');

    const { matched } = await handler.handle(req, res, { prefix: '/public/v1', context: { site } });

    if (!matched) next();
  });

  return router;
};
