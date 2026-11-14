import { z } from 'zod';
import { CustomFieldsData } from './translations/fields.ts';

/** Inputs several modules share. Each module's own fields live next to its procedures. */

export const Id = z.string().trim().min(1).max(100);

export const Ids = z.array(Id).max(500);

export const Language = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/u, 'A language code such as mn or en');

export const Name = z.string().trim().min(1).max(500);

export const LongText = z.string().max(2_000_000);

/** A slug someone typed; the server still makes it URL-safe and unique. */
export const SlugInput = z.string().trim().max(200);

export const Attachment = z.object({
  url: z.string().trim().min(1).max(2000),
  name: z.string().max(500).default(''),
  type: z.string().max(200).default(''),
  size: z.number().int().nonnegative().optional(),
  duration: z.number().nonnegative().optional(),
});

/** The media columns of posts and pages, every one optional on a change. */
export const MediaInput = z.object({
  thumbnail: Attachment.nullable().optional(),
  images: z.array(Attachment).max(200).optional(),
  video: Attachment.nullable().optional(),
  audio: Attachment.nullable().optional(),
  documents: z.array(Attachment).max(200).optional(),
  attachments: z.array(Attachment).max(200).optional(),
  pdfAttachment: z
    .object({ pdf: Attachment, pages: z.array(Attachment).max(500).default([]) })
    .nullable()
    .optional(),
  videoUrl: z.string().trim().max(2000).optional(),
  customFieldsData: CustomFieldsData.optional(),
});

/** Offset pages for admin lists, which show a total. */
export const Paging = z.object({
  page: z.number().int().min(1).default(1),
  perPage: z.number().int().min(1).max(200).default(20),
});

export const escapeLike = (text: string) => text.replaceAll(/[\\%_]/g, '\\$&');
