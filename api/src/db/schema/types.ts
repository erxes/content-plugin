import type { FieldType } from '../enums.ts';

/** A file core stores, as the UI's upload returns it. */
export interface Attachment {
  url: string;
  name: string;
  type: string;
  size?: number;
  duration?: number;
}

/** A PDF and the image of each of its pages, so websites can show it without a PDF viewer. */
export interface PdfAttachment {
  pdf: Attachment;
  pages: Attachment[];
}

/** A value for one of the website's custom fields, by the field's id. */
export interface CustomFieldValue {
  field: string;
  value: unknown;
}

/** A custom field inside a field group. */
export interface Field {
  id: string;
  label: string;
  code: string;
  type: FieldType;
  description?: string;
  isRequired: boolean;
  options: string[];
}

/** A block on a page; the website decides how each `type` renders. */
export interface PageItem {
  id: string;
  name?: string;
  type: string;
  content?: unknown;
  order: number;
  objectType?: string;
  objectId?: string;
  config?: unknown;
}
