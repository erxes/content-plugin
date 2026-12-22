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
import { forgetLinks } from '../public/file-links.ts';
import { coreFileIdOf, coreFileMention } from '../public/file-urls.ts';
import { isNewsroom } from '../newsroom.ts';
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
    .select({ since: websites.watermarkSince, kind: websites.kind })
    .from(websites)
    .where(eq(websites.id, post.websiteId));

  // The watermark is a newsroom's: a company's website keeps its images as they are.
  if (!website || !isNewsroom(website)) return;

  if (!takesWatermark(post.publishedAt, website.since)) return;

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

const IMG_TAG = /<img\b[^>]*>/giu;
const SRC = /\ssrc\s*=\s*["']([^"']+)["']/iu;

/** What the editor writes on an image, or each image of a gallery, whose watermark is off. */
const NO_WATERMARK = /\sdata-watermark\s*=\s*["']off["']/iu;

const fileIdsOf = (urls: string[]) =>
  new Set(urls.map(coreFileIdOf).filter((id) => id !== undefined));

/**
 * The core files a post shows as images, its thumbnail, its gallery and the images in its text,
 * split into those that take the watermark and those a member turned it off for: the thumbnail's
 * switch, an image in the post's `watermarkOff`, or one its text marks `data-watermark="off"`.
 * `watermarkOff` names a file for every language and wins; else a file shown both ways takes it.
 */
const imagesOf = (
  post: {
    thumbnail: Attachment | null;
    thumbnailWatermark: boolean;
    images: Attachment[];
    watermarkOff: string[];
  },
  texts: string[],
) => {
  const tags = texts.flatMap((html) => [...html.matchAll(IMG_TAG)].map((match) => match[0]));

  const inText = (on: boolean) =>
    tags.filter((tag) => NO_WATERMARK.test(tag) !== on).map((tag) => SRC.exec(tag)?.[1] ?? '');

  const turnedOff = new Set(post.watermarkOff);

  const wanted = new Set(
    [
      ...fileIdsOf([
        ...(post.thumbnail && post.thumbnailWatermark ? [post.thumbnail.url] : []),
        ...post.images.map((image) => image.url),
        ...inText(true),
      ]),
    ].filter((id) => !turnedOff.has(id)),
  );

  const off = fileIdsOf([
    ...(post.thumbnail && !post.thumbnailWatermark ? [post.thumbnail.url] : []),
    ...inText(false),
    ...post.watermarkOff.map(coreFileMention),
  ]);

  return { wanted: [...wanted], off: [...off].filter((id) => !wanted.has(id)) };
};

/**
 * The website's watermark and the post's images that still need it; nothing when the post
 * isn't live, the website's watermark is off, or the post went live before it was turned on.
 * The copies of images a member turned the watermark off for stop being served, and come back
 * as `dropped` for the job to delete.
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

    const { wanted, off } = imagesOf(post, [post.content, ...texts.map((text) => text.content)]);

    const dropped = off.length
      ? await tx
          .delete(watermarkedFiles)
          .where(inArray(watermarkedFiles.fileId, off))
          .returning({ fileId: watermarkedFiles.fileId, copyId: watermarkedFiles.copyId })
      : [];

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
      dropped,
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
 * that has none yet, and stores the copy; the copies of images whose watermark a member turned
 * off are deleted. Safe to run again: done images are skipped.
 */
export const watermarkPost = async (orgId: string, postId: string) => {
  const plan = await planOf(orgId, postId);

  if (!plan) return;

  const files = core.forOrg(orgId).files;

  forgetLinks(
    orgId,
    plan.dropped.map((row) => row.fileId),
  );
  await inOrder(plan.dropped, (row) => files.remove({ id: row.copyId }));

  if (!plan.fileIds.length) return;

  const logo = await logoOf(orgId, plan.watermark);

  // One image at a time: each holds a full image in memory.
  await inOrder(plan.fileIds, (fileId) =>
    watermarkFile(orgId, plan.websiteId, plan.watermark, logo, fileId),
  );

  // A link given before its copy was made would keep serving the original for a while.
  forgetLinks(orgId, plan.fileIds);

  logger.info({ orgId, postId, images: plan.fileIds.length }, 'post images watermarked');
};
