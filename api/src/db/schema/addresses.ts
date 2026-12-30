import { index, primaryKey, text, uniqueIndex } from 'drizzle-orm/pg-core';
import { createdAt, id, orgId, updatedAt, websiteId } from '../columns.ts';
import { ADDRESSED } from '../enums.ts';
import { table } from '../table.ts';
import { websiteRef } from './website-ref.ts';

/**
 * A slug a post, page, category or tag had before its address changed, in any language. The
 * website API still finds the object by it and answers its slug now, so old links keep working. A
 * slug in use wins over a former one.
 */
export const formerSlugs = table(
  'former_slugs',
  {
    orgId: orgId(),
    websiteId: websiteId(),
    objectType: text({ enum: ADDRESSED }).notNull(),
    slug: text().notNull(),
    objectId: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({
      name: 'content_former_slugs_pkey',
      columns: [t.orgId, t.websiteId, t.objectType, t.slug],
    }),
    websiteRef('content_former_slugs_website_fkey', t),
    index('content_former_slugs_object_idx').on(t.orgId, t.objectType, t.objectId),
  ],
);

export const REDIRECT_PATH_INDEX = 'content_redirects_website_path_key';

/** An address on the website that opens another: a page that moved, or a campaign's short link. */
export const redirects = table(
  'redirects',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    /** A path on the website, `/old-page`, with its query if it matters. */
    fromPath: text().notNull(),
    /** A path on the website or a full address elsewhere. */
    toUrl: text().notNull(),
    createdBy: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_redirects_website_fkey', t),
    uniqueIndex(REDIRECT_PATH_INDEX).on(t.orgId, t.websiteId, t.fromPath),
  ],
);
