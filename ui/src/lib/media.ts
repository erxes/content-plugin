import { z } from 'zod';
import { AttachmentSchema } from './files.ts';
import { PdfAttachmentSchema } from './pdf.ts';
import type { Outputs } from './types.ts';

/** The files a post or a page carries besides its body, its PDF and its video link. */
export type Media = Pick<
  Outputs['posts']['get']['post'],
  | 'thumbnail'
  | 'images'
  | 'video'
  | 'audio'
  | 'documents'
  | 'attachments'
  | 'pdfAttachment'
  | 'videoUrl'
>;

/** Nothing attached. */
export const noMedia: Media = {
  thumbnail: null,
  images: [],
  video: null,
  audio: null,
  documents: [],
  attachments: [],
  pdfAttachment: null,
  videoUrl: '',
};

/** The media of a saved post or page, or of a form's values, as the other takes them. */
export const mediaOf = (row: Media): Media => ({
  thumbnail: row.thumbnail,
  images: row.images,
  video: row.video,
  audio: row.audio,
  documents: row.documents,
  attachments: row.attachments,
  pdfAttachment: row.pdfAttachment,
  videoUrl: row.videoUrl.trim(),
});

/** The media fields of a post's or a page's form. */
export const MediaSchema = {
  thumbnail: AttachmentSchema.nullable(),
  images: z.array(AttachmentSchema),
  video: AttachmentSchema.nullable(),
  audio: AttachmentSchema.nullable(),
  documents: z.array(AttachmentSchema),
  attachments: z.array(AttachmentSchema),
  pdfAttachment: PdfAttachmentSchema.nullable(),
  videoUrl: z.string(),
};
