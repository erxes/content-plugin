import { CORE_API_PREFIX } from '@erxes/core-contract';
import { enqueueJob } from '@erxes/plugin-sdk';
import { and, eq, inArray } from 'drizzle-orm';
import { config } from '#/config.ts';
import { core, JOBS } from '#/core.ts';
import { type Tx, withOrg } from '#/db/client.ts';
import type { PostStatus } from '#/db/enums.ts';
import { posts } from '#/db/schema/posts.ts';
import type { Attachment, Watermark } from '#/db/schema/shapes.ts';
import { translations } from '#/db/schema/translations.ts';
import { watermarkedFiles } from '#/db/schema/watermarked-files.ts';
import { websites } from '#/db/schema/websites.ts';
import { logger } from '#/logger.ts';
import { inOrder } from '#/sequence.ts';
import { coreFileIdOf } from '../public/file-urls.ts';
import { isWatermarkable, watermarkImage } from './compose.ts';
import { notTrashed } from '../posts/query.ts';

/** A live post went live after its website's watermark was turned on. */
const takesWatermark = (publishedAt: Date | null, since: Date | null) =>
  publishedAt !== null && since !== null && publishedAt >= since;

/**
 * In the transaction that saves a live post, queues watermarking its images when its website's
 * watermark was on before the post went live. Each save queues one, so an image added while one
 * runs is not missed; images already done are skipped.
 */
export const queueWatermark = async (
  tx: Tx,
  orgId: string,
  post: { id: string; websiteId: string; status: PostStatus; publishedAt: Date | null },
) => {
  if (post.status !== 'published') return;

  const [website] = await tx
    .select({ since: websites.watermarkSince })
    .from(websites)
    .where(eq(websites.id, post.websiteId));

  if (!takesWatermark(post.publishedAt, website?.since ?? null)) return;

  await enqueueJob(tx, { orgId, name: JOBS.watermark, payload: { postId: post.id } });
};

/** The watermarked copy of a core file, once a live post's job made one. */
export const watermarkedCopyOf = async (orgId: string, fileId: string) => {
  const [row] = await withOrg(orgId, (tx) =>
    tx
      .select({ copyId: watermarkedFiles.copyId })
      .from(watermarkedFiles)
      .where(eq(watermarkedFiles.fileId, fileId)),
  );

  return row?.copyId;
};

const IMG_SRC = /<img\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/giu;

/** The core files a post shows as images: its thumbnail, its gallery and the images in its text. */
const imageIdsOf = (
  post: { thumbnail: Attachment | null; images: Attachment[] },
  texts: string[],
) => {
  const urls = [
    ...(post.thumbnail ? [post.thumbnail.url] : []),
    ...post.images.map((image) => image.url),
    ...texts.flatMap((html) => [...html.matchAll(IMG_SRC)].map((match) => match[1] ?? '')),
  ];

  return [...new Set(urls.map(coreFileIdOf).filter((id) => id !== undefined))];
};

/**
 * The website's watermark and the post's images that still need it; nothing when the post
 * isn't live, the website's watermark is off, or the post went live before it was turned on.
 */
const planOf = (orgId: string, postId: string) =>
  withOrg(orgId, async (tx) => {
    const [post] = await tx
      .select()
      .from(posts)
      .where(and(eq(posts.id, postId), notTrashed));

    if (post?.status !== 'published' || !post.publishedAt) return null;

    const [website] = await tx
      .select({ watermark: websites.watermark, since: websites.watermarkSince })
      .from(websites)
      .where(eq(websites.id, post.websiteId));

    if (!website?.watermark || !takesWatermark(post.publishedAt, website.since)) return null;

    const texts = await tx
      .select({ content: translations.content })
      .from(translations)
      .where(and(eq(translations.objectType, 'post'), eq(translations.objectId, postId)));

    const wanted = imageIdsOf(post, [post.content, ...texts.map((text) => text.content)]);

    const done = wanted.length
      ? await tx
          .select({ fileId: watermarkedFiles.fileId })
          .from(watermarkedFiles)
          .where(inArray(watermarkedFiles.fileId, wanted))
      : [];

    const doneIds = new Set(done.map((row) => row.fileId));

    return {
      websiteId: post.websiteId,
      watermark: website.watermark,
      fileIds: wanted.filter((id) => !doneIds.has(id)),
    };
  });

const CORE_SIGNED = `${CORE_API_PREFIX}/files/signed/`;

/**
 * Where the job reads or writes a storage link: a bucket's link as it is, and core's own for local
 * storage (`/core/v1/files/signed/…`) at `CORE_URL`. Core gives plugins that one under its public
 * address, which a server inside the deployment may not reach.
 */
const storageUrl = (url: string) => {
  const link = new URL(url, config.coreUrl);

  return link.pathname.startsWith(CORE_SIGNED)
    ? new URL(`${link.pathname}${link.search}`, config.coreUrl)
    : link;
};

const download = async (url: string) => {
  const response = await fetch(storageUrl(url), { signal: AbortSignal.timeout(60_000) });

  if (!response.ok) throw new Error(`HTTP ${response.status} reading a file from storage`);

  return Buffer.from(await response.arrayBuffer());
};

/** Stores the bytes as a new core file of the plugin's, as the UI's upload does. */
const store = async (orgId: string, name: string, contentType: string, bytes: Buffer) => {
  const files = core.forOrg(orgId).files;
  const { file, upload } = await files.createUpload({ name, contentType, size: bytes.length });

  const sent = await fetch(storageUrl(upload.url), {
    method: upload.method,
    headers: upload.headers,
    body: new Uint8Array(bytes),
    signal: AbortSignal.timeout(60_000),
  });

  if (!sent.ok) throw new Error(`HTTP ${sent.status} storing a watermarked image`);

  return files.complete({ id: file.id });
};

/** The logo's bytes, from core. */
const logoOf = async (orgId: string, watermark: Watermark) => {
  const logoId = coreFileIdOf(watermark.logo.url);

  if (!logoId) throw new Error('The watermark logo is not a core file');

  const logo = await core.forOrg(orgId).files.get({ id: logoId });

  if (!logo.downloadUrl) throw new Error('The watermark logo has no download link');

  return download(logo.downloadUrl);
};

/** Watermarks one image and records its copy; a copy another run recorded first is deleted. */
const watermarkFile = async (
  orgId: string,
  websiteId: string,
  watermark: Watermark,
  logo: Buffer,
  fileId: string,
) => {
  const files = core.forOrg(orgId).files;
  const original = await files.get({ id: fileId });
  const type = original.contentType;

  if (!isWatermarkable(type) || !original.downloadUrl) return;

  const marked = await watermarkImage(await download(original.downloadUrl), type, logo, watermark);
  const copy = await store(orgId, original.name, type, marked);

  const recorded = await withOrg(orgId, (tx) =>
    tx
      .insert(watermarkedFiles)
      .values({ orgId, websiteId, fileId, copyId: copy.id })
      .onConflictDoNothing()
      .returning({ copyId: watermarkedFiles.copyId }),
  );

  if (!recorded.length) await files.remove({ id: copy.id });
};

/**
 * Core's `posts.watermark` job: draws the website's watermark on each of the live post's images
 * that has none yet, and stores the copy. Safe to run again: done images are skipped.
 */
export const watermarkPost = async (orgId: string, postId: string) => {
  const plan = await planOf(orgId, postId);

  if (!plan?.fileIds.length) return;

  const logo = await logoOf(orgId, plan.watermark);

  // One image at a time: each holds a full image in memory.
  await inOrder(plan.fileIds, (fileId) =>
    watermarkFile(orgId, plan.websiteId, plan.watermark, logo, fileId),
  );

  logger.info({ orgId, postId, images: plan.fileIds.length }, 'post images watermarked');
};
