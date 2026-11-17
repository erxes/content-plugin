import type { OpenAPI } from '@orpc/openapi';
import { and, eq, inArray, or, sql, type SQL } from 'drizzle-orm';
import { type PgTable, unionAll } from 'drizzle-orm/pg-core';
import express, { type Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { core } from '#/core.ts';
import { type Tx, withOrg } from '#/db/client.ts';
import { menuItems, pages } from '#/db/schema/pages.ts';
import { categories, posts } from '#/db/schema/posts.ts';
import { translations } from '#/db/schema/translations.ts';
import { websites } from '#/db/schema/websites.ts';
import { logger } from '#/logger.ts';
import { coreFileMention, FILE_ID } from './file-urls.ts';

const Params = z.object({
  orgId: z.string().min(1).max(100),
  fileId: z.string().regex(FILE_ID),
});

const REUSE_MS = 60_000;
const links = new Map<string, { url: string; until: number }>();

const pathParameter = (name: string, description: string) =>
  ({ name, in: 'path', required: true, description, schema: { type: 'string' } }) as const;

export const filesPaths = {
  '/public/files/{orgId}/{fileId}': {
    get: {
      operationId: 'publicFile',
      summary: 'A file of published content, with no key',
      description:
        "Use it in `<img src>`: the `publicUrl` next to each file in these answers. It redirects to the file's short-lived storage link and answers 404 for a file no published post or page, active category, menu, translation or site setting names.",
      security: [],
      parameters: [
        pathParameter('orgId', 'The organisation, as in the website key'),
        pathParameter('fileId', 'The id in `/core/v1/files/{fileId}/download`'),
      ],
      responses: {
        '302': { description: 'To the file; browsers may keep it for a minute' },
        '404': { description: 'Not in published content' },
      },
    },
  },
} satisfies OpenAPI.PathsObject;

const mentions = (table: PgTable, fileId: string) =>
  sql`strpos(${table}::text, ${coreFileMention(fileId)}) > 0`;

const livePosts = (tx: Tx) =>
  tx.select({ id: posts.id }).from(posts).where(eq(posts.status, 'published'));

const publishedPages = (tx: Tx) =>
  tx.select({ id: pages.id }).from(pages).where(eq(pages.status, 'published'));

const activeCategories = (tx: Tx) =>
  tx.select({ id: categories.id }).from(categories).where(eq(categories.status, 'active'));

const shownTranslation = (tx: Tx): SQL | undefined =>
  or(
    inArray(translations.objectType, ['menu', 'tag']),
    and(eq(translations.objectType, 'post'), inArray(translations.objectId, livePosts(tx))),
    and(eq(translations.objectType, 'page'), inArray(translations.objectId, publishedPages(tx))),
    and(
      eq(translations.objectType, 'category'),
      inArray(translations.objectId, activeCategories(tx)),
    ),
  );

const isPublic = (orgId: string, fileId: string) =>
  withOrg(orgId, async (tx) => {
    const found = await unionAll(
      tx.select({ id: websites.id }).from(websites).where(mentions(websites, fileId)),
      tx
        .select({ id: posts.id })
        .from(posts)
        .where(and(eq(posts.status, 'published'), mentions(posts, fileId))),
      tx
        .select({ id: pages.id })
        .from(pages)
        .where(and(eq(pages.status, 'published'), mentions(pages, fileId))),
      tx
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.status, 'active'), mentions(categories, fileId))),
      tx.select({ id: menuItems.id }).from(menuItems).where(mentions(menuItems, fileId)),
      tx
        .select({ id: translations.id })
        .from(translations)
        .where(and(mentions(translations, fileId), shownTranslation(tx))),
    ).limit(1);

    return found.length > 0;
  });

const linkOf = async (orgId: string, fileId: string) => {
  const key = `${orgId}/${fileId}`;
  const cached = links.get(key);

  if (cached && cached.until > Date.now()) return cached.url;

  links.delete(key);

  if (!(await isPublic(orgId, fileId))) return null;

  const file = await core.forOrg(orgId).files.get({ id: fileId });

  if (!file.downloadUrl) return null;

  links.set(key, { url: file.downloadUrl, until: Date.now() + REUSE_MS });

  return file.downloadUrl;
};

export const filesRouter = (): Router => {
  const router = express.Router();

  const limit = rateLimit({
    windowMs: 60_000,
    limit: 1200,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => String(req.params.orgId),
    validate: { keyGeneratorIpFallback: false },
    message: {
      code: 'RATE_LIMITED',
      status: 429,
      message: 'Too many requests, try again in a minute',
    },
  });

  router.get('/:orgId/:fileId', limit, async (req, res) => {
    const params = Params.safeParse(req.params);

    if (!params.success) {
      res.sendStatus(404);

      return;
    }

    const { orgId, fileId } = params.data;

    try {
      const url = await linkOf(orgId, fileId);

      if (!url) {
        res.sendStatus(404);

        return;
      }

      res.set('cache-control', `public, max-age=${REUSE_MS / 1000}`).redirect(302, url);
    } catch (error) {
      logger.warn({ err: error, orgId, fileId }, 'content file not served');
      res.sendStatus(404);
    }
  });

  return router;
};
