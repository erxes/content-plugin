import { text, unique } from 'drizzle-orm/pg-core';
import { emptyTextArray, id, orgId, updatedAt, websiteId } from '../columns.ts';
import { table } from '../table.ts';
import { websiteRef } from './website-ref.ts';

/**
 * The post types a member works in on a website, such as a video editor's Videos. A member with a
 * row sees, writes, changes and deletes only posts of those types, their own included; what they
 * may do with them is still their role's. No row: every type. A row left empty, once its types
 * are deleted, still limits the member, to no posts.
 */
export const postTypeAccess = table(
  'post_type_access',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    /** Core's team member. */
    userId: text().notNull(),
    /** As `posts.type` holds them: `post` for plain posts, or a post type's id. */
    typeIds: text().array().notNull().default(emptyTextArray),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_post_type_access_website_fkey', t),
    unique('content_post_type_access_key').on(t.orgId, t.websiteId, t.userId),
  ],
);
