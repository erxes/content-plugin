import { z } from 'zod';
import { FIELD_TYPES, RULE_OPERATORS, RULE_PARAMS, WATERMARK_POSITIONS } from '../enums.ts';

/** A file core stores, as the UI's upload returns it. */
export const Attachment = z.object({
  url: z.string().trim().min(1).max(2000),
  name: z.string().max(500).default(''),
  type: z.string().max(200).default(''),
  size: z.number().int().nonnegative().optional(),
  duration: z.number().nonnegative().optional(),
  /** What an image shows, in words, for screen readers and search engines. */
  alt: z.string().trim().max(500).optional(),
  /** What readers see under it, and who made it, as the media library has them. */
  caption: z.string().trim().max(1000).optional(),
  credit: z.string().trim().max(300).optional(),
});

export type Attachment = z.infer<typeof Attachment>;

/**
 * A website's watermark: its PNG logo drawn on the images of posts published while it is on,
 * `size` percent of each image's width, at `opacity` percent.
 */
export const Watermark = z.object({
  logo: Attachment.refine((file) => file.type === 'image/png', 'The logo must be a PNG'),
  position: z.enum(WATERMARK_POSITIONS),
  size: z.int().min(5).max(50),
  opacity: z.int().min(10).max(100),
});

export type Watermark = z.infer<typeof Watermark>;

/** The most pages a PDF attachment may have; the member's browser makes an image of each. */
export const PDF_PAGES_MAX = 100;

/**
 * A PDF and the image of each of its pages, in order, so websites can show it without a PDF
 * viewer. The editor makes the page images in the browser and uploads them with the PDF.
 */
export const PdfAttachment = z.object({
  pdf: Attachment.refine(
    (file) => file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'),
    'A PDF file',
  ),
  pages: z
    .array(Attachment.refine((file) => file.type.startsWith('image/'), 'An image of the page'))
    .min(1, 'An image of each page')
    .max(PDF_PAGES_MAX, `Up to ${PDF_PAGES_MAX} pages`),
});

export type PdfAttachment = z.infer<typeof PdfAttachment>;

/** A value for one of the website's custom fields, by the field's id. */
export interface CustomFieldValue {
  field: string;
  value: unknown;
}

/** What every custom field has, one in a repeater's rows included. */
const FieldBase = z.object({
  id: z.string().max(100),
  label: z.string().trim().min(1).max(500),
  code: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[a-zA-Z0-9_]+$/u, 'Letters, digits and _ only'),
  description: z.string().max(5000).default(''),
  isRequired: z.boolean().default(false),
  options: z.array(z.string().max(500)).max(500).default([]),
});

/** A field of a repeater's rows: any type but another repeater. */
export const RowField = FieldBase.extend({
  type: z.enum(FIELD_TYPES).exclude(['repeater']).default('text'),
});

export type RowField = z.infer<typeof RowField>;

/** A custom field inside a field group. */
export const Field = FieldBase.extend({
  type: z.enum(FIELD_TYPES).default('text'),
  /** A repeater's fields, which each of its rows fills in; none on another type. */
  fields: z.array(RowField).max(50).default([]),
});

export type Field = z.infer<typeof Field>;

/** One condition on where a field group shows: `{ param: 'postType', operator: 'is', value: 'post' }`. */
export const FieldGroupRule = z.object({
  param: z.enum(RULE_PARAMS),
  operator: z.enum(RULE_OPERATORS),
  value: z.string().trim().min(1).max(100),
});

export type FieldGroupRule = z.infer<typeof FieldGroupRule>;

/**
 * Rule groups a field group holds. Migration 0043 made one per post type, page and post the old
 * lists named, and two per category, from lists of up to 500 ids each: 2,500 at most. Migration
 * 0044 took the post ones out.
 */
export const MAX_RULE_GROUPS = 2500;

/**
 * Where a field group shows: it shows on a record when every rule of any one group matches it
 * (the groups are OR, the rules in a group AND). No groups: it shows nowhere.
 */
export const FieldGroupRules = z.array(z.array(FieldGroupRule).min(1).max(20)).max(MAX_RULE_GROUPS);

export type FieldGroupRules = z.infer<typeof FieldGroupRules>;

/** A block on a page; the website decides how each `type` renders. */
export const PageItem = z.object({
  id: z.string().max(100),
  name: z.string().max(500).optional(),
  type: z.string().trim().min(1).max(100),
  content: z.unknown().optional(),
  order: z.number().int(),
  objectType: z.string().max(100).optional(),
  objectId: z.string().max(100).optional(),
  config: z.unknown().optional(),
});

export type PageItem = z.infer<typeof PageItem>;

/** A library file in a ZIP a member asked for, as it was then. */
export interface ZipFile {
  /** The file in core. */
  fileId: string;
  /** The folders it is in, each name safe to make on a disk, from the top. */
  folders: string[];
  name: string;
  /** Bytes. */
  size: number;
  /** When it was uploaded. */
  createdAt: string;
}
