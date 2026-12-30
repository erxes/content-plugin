import { z } from 'zod';
import { Attachment, PdfAttachment } from '#/db/schema/shapes.ts';
import { CustomFieldsData } from './translations/fields.ts';

/** Inputs several modules share. Each module's own fields live next to its procedures. */

export const Id = z.string().trim().min(1).max(100);

export const Ids = z.array(Id).max(500);

/** The records one call changes together, all or none. */
export const BatchIds = z.array(Id).min(1).max(500);

/** A language code such as `mn`, `zh-cn`, or `zh_cn` as older websites store it. */
export const Language = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z]{2,3}([-_][a-z0-9]{2,8})?$/u, 'A language code such as mn or en');

export const Name = z.string().trim().min(1).max(500);

/** A slug someone typed; the server still makes it URL-safe and unique. */
export const SlugInput = z.string().trim().max(200);

/** A slug kept exactly as an old site had it: one address segment, never changed or suffixed. */
const ExactSlug = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[^\s/?#]+$/u, 'One address segment, with no spaces, /, ? or #');

/** What an import keeps of a record from an old site: its id, its exact slug and its dates. */
export const Imported = {
  /** The old site's id, which the record keeps: importing it again returns the first copy. */
  id: Id,
  websiteId: Id,
  slug: ExactSlug,
  createdAt: z.coerce.date(),
  /** `createdAt` when not given. */
  updatedAt: z.coerce.date().optional(),
};

/** The media columns of posts and pages, every one optional on a change. */
export const MediaInput = z.object({
  thumbnail: Attachment.nullable().optional(),
  images: z.array(Attachment).max(200).optional(),
  video: Attachment.nullable().optional(),
  audio: Attachment.nullable().optional(),
  documents: z.array(Attachment).max(200).optional(),
  attachments: z.array(Attachment).max(200).optional(),
  pdfAttachment: PdfAttachment.nullable().optional(),
  videoUrl: z.string().trim().max(2000).optional(),
  customFieldsData: CustomFieldsData.optional(),
});

/** The search engine text of posts, pages and categories, every one optional on a change. */
export const SeoInput = z.object({
  seoTitle: z.string().max(1000).optional(),
  seoDescription: z.string().max(5000).optional(),
  seoKeywords: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
  seoImage: Attachment.nullable().optional(),
});

/** Offset pages for admin lists, which show a total. */
export const Paging = z.object({
  page: z.number().int().min(1).default(1),
  perPage: z.number().int().min(1).max(200).default(20),
});
