import { CORE_API_PREFIX } from '@erxes/core-contract';
import { z } from 'zod';
import { config } from '#/config.ts';
import type { Attachment, PdfAttachment } from '#/db/schema/shapes.ts';

export const FILE_ID = /^[A-Za-z0-9_-]{1,100}$/u;

const CORE_FILE = /\/files\/([A-Za-z0-9_-]{1,100})\/download(?:[?#]|$)/u;

export const coreFileMention = (fileId: string) => `/files/${fileId}/download`;

/** The core file an address names (`…/files/<id>/download`), if it names one. */
export const coreFileIdOf = (url: string) => CORE_FILE.exec(url)?.[1];

const publicFileUrl = (orgId: string, fileId: string) =>
  `${config.publicUrl}/public/files/${encodeURIComponent(orgId)}/${encodeURIComponent(fileId)}`;

/**
 * Core file addresses in HTML, as the editor stores them (`/core/v1/files/<id>/download`),
 * with core's origin in front or not: an image or a file link in a post's body.
 */
const CORE_FILE_IN_HTML = new RegExp(
  `(?:https?://[A-Za-z0-9.-]+(?::\\d+)?)?${CORE_API_PREFIX}/files/([A-Za-z0-9_-]{1,100})/download`,
  'gu',
);

/** HTML with each core file address swapped for its public one, so `<img src>` works on the site. */
const withPublicLinks = (orgId: string, html: string) =>
  html.replaceAll(CORE_FILE_IN_HTML, (_address, fileId: string) => publicFileUrl(orgId, fileId));

/** A file's address websites can open: a core file's public one, any other address as it is. */
export const publicUrlOf = (orgId: string, url: string) => {
  const fileId = coreFileIdOf(url);

  return fileId ? publicFileUrl(orgId, fileId) : url;
};

export const PublicAttachment = z.object({
  url: z.string(),
  publicUrl: z.string(),
  name: z.string(),
  type: z.string(),
  size: z.number().optional(),
  duration: z.number().optional(),
  alt: z.string().optional(),
  caption: z.string().optional(),
  credit: z.string().optional(),
});

export const PublicMedia = {
  thumbnail: PublicAttachment.nullable(),
  images: z.array(PublicAttachment),
  video: PublicAttachment.nullable(),
  audio: PublicAttachment.nullable(),
  documents: z.array(PublicAttachment),
  attachments: z.array(PublicAttachment),
  pdfAttachment: z.object({ pdf: PublicAttachment, pages: z.array(PublicAttachment) }).nullable(),
};

export const PublicSiteImages = {
  metaImage: PublicAttachment.nullable(),
  siteLogo: PublicAttachment.nullable(),
  favicon: PublicAttachment.nullable(),
};

interface Media {
  content: string;
  thumbnail: Attachment | null;
  images: Attachment[];
  video: Attachment | null;
  audio: Attachment | null;
  documents: Attachment[];
  attachments: Attachment[];
  pdfAttachment: PdfAttachment | null;
}

interface SiteImages {
  metaImage: Attachment | null;
  siteLogo: Attachment | null;
  favicon: Attachment | null;
}

const linker = (orgId: string) => {
  const one = (file: Attachment) => ({ ...file, publicUrl: publicUrlOf(orgId, file.url) });
  const maybe = (file: Attachment | null) => (file ? one(file) : null);

  return { one, maybe };
};

export const withPublicMedia = <T extends Media>(orgId: string, row: T) => {
  const { one, maybe } = linker(orgId);

  return {
    ...row,
    content: withPublicLinks(orgId, row.content),
    thumbnail: maybe(row.thumbnail),
    images: row.images.map(one),
    video: maybe(row.video),
    audio: maybe(row.audio),
    documents: row.documents.map(one),
    attachments: row.attachments.map(one),
    pdfAttachment: row.pdfAttachment
      ? { pdf: one(row.pdfAttachment.pdf), pages: row.pdfAttachment.pages.map(one) }
      : null,
  };
};

/** One file with the address a website shows it at, or null. */
export const withPublicFile = (orgId: string, file: Attachment | null) => linker(orgId).maybe(file);

export const withPublicSiteImages = <T extends SiteImages>(orgId: string, row: T) => {
  const { maybe } = linker(orgId);

  return {
    ...row,
    metaImage: maybe(row.metaImage),
    siteLogo: maybe(row.siteLogo),
    favicon: maybe(row.favicon),
  };
};

const Linkable = z.looseObject({ url: z.string() });

export const withPublicUrls = (orgId: string, value: unknown): unknown => {
  if (Array.isArray(value)) return value.map((item) => withPublicUrls(orgId, item));

  const file = Linkable.safeParse(value);

  return file.success ? { ...file.data, publicUrl: publicUrlOf(orgId, file.data.url) } : value;
};
