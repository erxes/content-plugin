import type { OpenAPI } from '@orpc/openapi';
import { and, eq } from 'drizzle-orm';
import express, { type Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { withOrg } from '#/db/client.ts';
import { banners } from '#/db/schema/banners.ts';
import { websites } from '#/db/schema/websites.ts';
import { logger } from '#/logger.ts';
import { countBanners, liveNow } from '../banners/live.ts';

const Params = z.object({
  orgId: z.string().min(1).max(100),
  bannerId: z.string().min(1).max(100),
});

const pathParameter = (name: string, description: string) =>
  ({ name, in: 'path', required: true, description, schema: { type: 'string' } }) as const;

export const bannerClickPaths = {
  '/public/banners/{orgId}/{bannerId}/click': {
    get: {
      operationId: 'bannerClick',
      summary: "A banner's link, with no token",
      description:
        "Each banner's `clickUrl` from `/portal/v1/banners`: it counts the click and redirects to the banner's link. It answers 404 once the banner stops showing or the website turns banners off.",
      security: [],
      parameters: [
        pathParameter('orgId', 'The organisation, as in `clickUrl`'),
        pathParameter('bannerId', 'The banner'),
      ],
      responses: {
        '302': { description: "To the banner's link" },
        '404': { description: 'Not showing now' },
      },
    },
  },
} satisfies OpenAPI.PathsObject;

/** The link of a banner showing now on a website with banners on; counts the click. */
const follow = (orgId: string, bannerId: string) =>
  withOrg(orgId, async (tx) => {
    const [banner] = await tx
      .select({ link: banners.link })
      .from(banners)
      .innerJoin(websites, eq(websites.id, banners.websiteId))
      .where(
        and(
          eq(banners.id, bannerId),
          eq(websites.bannersEnabled, true),
          eq(websites.kind, 'news'),
          liveNow(),
        ),
      );

    if (!banner?.link) return null;

    await countBanners(tx, orgId, [bannerId], 'clicks');

    return banner.link;
  });

export const bannerClicksRouter = (): Router => {
  const router = express.Router();

  // Per visitor: a click is a person following a link, never a burst.
  const limit = rateLimit({
    windowMs: 60_000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      code: 'RATE_LIMITED',
      status: 429,
      message: 'Too many requests, try again in a minute',
    },
  });

  router.get('/:orgId/:bannerId/click', limit, async (req, res) => {
    const params = Params.safeParse(req.params);

    if (!params.success) {
      res.sendStatus(404);

      return;
    }

    const { orgId, bannerId } = params.data;

    try {
      const link = await follow(orgId, bannerId);

      if (!link) {
        res.sendStatus(404);

        return;
      }

      res.set('cache-control', 'no-store').redirect(302, link);
    } catch (error) {
      logger.warn({ err: error, orgId, bannerId }, 'banner click not followed');
      res.sendStatus(404);
    }
  });

  return router;
};
