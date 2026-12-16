import { primaryKey, text } from 'drizzle-orm/pg-core';
import { createdAt, orgId, websiteId } from '../columns.ts';
import { table } from '../table.ts';
import { websiteRef } from './website-ref.ts';

/**
 * The watermarked copy core stores of an image in a post, made when the post went live
 * (`modules/watermarks/`). Websites get the copy at the image's public address; members keep
 * editing the original.
 */
export const watermarkedFiles = table(
  'watermarked_files',
  {
    orgId: orgId(),
    websiteId: websiteId(),
    /** The core file members uploaded. */
    fileId: text().notNull(),
    /** The core file with the website's watermark on it. */
    copyId: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ name: 'content_watermarked_files_pkey', columns: [t.orgId, t.fileId] }),
    websiteRef('content_watermarked_files_website_fkey', t),
  ],
);
