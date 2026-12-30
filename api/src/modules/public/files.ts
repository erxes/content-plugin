import type { OpenAPI } from '@orpc/openapi';
import express, { type Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { core } from '#/core.ts';
import { logger } from '#/logger.ts';
import { watermarkedCopyOf } from '../watermarks/job.ts';
import { readPreview } from '../previews/token.ts';
import { isAuthorPhoto } from './authors.ts';
import { REUSE_MS, reusedLink, reuseLink } from './file-links.ts';
import { coreFileMention, FILE_ID } from './file-urls.ts';
import { sizedLink } from './image-size.ts';
import { namedInPost, namedInPublished } from './published.ts';

const Params = z.object({
  orgId: z.string().min(1).max(100),
  fileId: z.string().regex(FILE_ID),
});

const pathParameter = (name: string, description: string) =>
  ({ name, in: 'path', required: true, description, schema: { type: 'string' } }) as const;

export const filesPaths = {
  '/public/files/{orgId}/{fileId}': {
    get: {
      operationId: 'publicFile',
      summary: 'A file of published content, with no token',
      description:
        "Use it in `<img src>`: the `publicUrl` next to each file in these answers. It redirects to the file's short-lived storage link and answers 404 for a file no published post or page, active category, menu, translation or site setting names, and that is not the profile photo of a member who wrote a published post.",
      security: [],
      parameters: [
        pathParameter('orgId', 'The organisation, as in `publicUrl`'),
        pathParameter('fileId', 'The id in `/core/v1/files/{fileId}/download`'),
        {
          name: 'w',
          in: 'query',
          required: false,
          description:
            'For an image: at most this many pixels wide, 16 to 4096, for `srcset`. Served in full where the organisation keeps files outside Cloudflare Images',
          schema: { type: 'integer', minimum: 16, maximum: 4096 },
        },
        {
          name: 'preview',
          in: 'query',
          required: false,
          description:
            "A preview link's token, which `GET /portal/v1/preview` adds: it opens the previewed post's files, draft or not",
          schema: { type: 'string' },
        },
      ],
      responses: {
        '302': { description: 'To the file; browsers may keep it for a minute' },
        '404': { description: 'Not in published content' },
      },
    },
  },
} satisfies OpenAPI.PathsObject;

const isPublic = async (orgId: string, fileId: string) =>
  (await namedInPublished(orgId, [coreFileMention(fileId)], 'file')).size > 0 ||
  isAuthorPhoto(orgId, fileId);

const linkOf = async (orgId: string, fileId: string) => {
  const reused = reusedLink(orgId, fileId);

  if (reused) return reused;

  if (!(await isPublic(orgId, fileId))) return null;

  // A post's image goes out with the website's watermark once its copy is made.
  const served = (await watermarkedCopyOf(orgId, fileId)) ?? fileId;
  const file = await core.forOrg(orgId).files.get({ id: served });

  if (!file.downloadUrl) return null;

  reuseLink(orgId, fileId, file.downloadUrl);

  return file.downloadUrl;
};

/** The file's storage link when the preview token's post names it; never cached or watermarked. */
const previewLinkOf = async (orgId: string, fileId: string, token: string) => {
  const opened = readPreview(token);

  if (opened?.orgId !== orgId) return null;

  if (!(await namedInPost(orgId, opened.postId, coreFileMention(fileId)))) return null;

  return (await core.forOrg(orgId).files.get({ id: fileId })).downloadUrl ?? null;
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
    const preview = typeof req.query.preview === 'string' ? req.query.preview : null;

    try {
      const url = preview
        ? await previewLinkOf(orgId, fileId, preview)
        : await linkOf(orgId, fileId);

      if (!url) {
        res.sendStatus(404);

        return;
      }

      res
        .set('cache-control', preview ? 'private, no-store' : `public, max-age=${REUSE_MS / 1000}`)
        .redirect(302, sizedLink(url, req.query.w));
    } catch (error) {
      logger.warn({ err: error, orgId, fileId }, 'content file not served');
      res.sendStatus(404);
    }
  });

  return router;
};
