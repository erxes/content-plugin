import { text, unique } from 'drizzle-orm/pg-core';
import { emptyTextArray, id, orgId, updatedAt, websiteId } from '../columns.ts';
import { table } from '../table.ts';
import { websiteRef } from './website-ref.ts';

/**
 * The categories a member works in on a website, such as a regional editor's region. A member
 * with a row sees only posts in those categories or their subcategories (and their own), and
 * puts posts only in them. No row: every category. A row left empty, once its categories are
 * deleted, still limits the member, to their own posts.
 */
export const categoryAccess = table(
  'category_access',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    /** Core's team member. */
    userId: text().notNull(),
    categoryIds: text().array().notNull().default(emptyTextArray),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_category_access_website_fkey', t),
    unique('content_category_access_key').on(t.orgId, t.websiteId, t.userId),
  ],
);
