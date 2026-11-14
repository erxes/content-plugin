// Draft tables for content, written by migration/checklist.ts from the Mongoose
// schemas. Nothing imports this file: move a table into api/src/db/schema.ts when
// you port its module, pick real types (integer, enums, foreign keys), then run
// `pnpm db:generate` and add its core_enable_tenant_rls line (schema-change skill).
import { boolean, doublePrecision, index, jsonb, text, timestamp } from 'drizzle-orm/pg-core';
import { table } from '../api/src/db/table.ts';

/** From `cms_postiz_deliveries` (content_api/src/modules/cms/postiz/model.ts:25). */
export const contentCmsPostizDeliveries = table(
  'cms_postiz_deliveries',
  {
    // The Mongo `_id`, kept as text so references survive the import.
    id: text().primaryKey(),
    orgId: text().notNull(),
    subdomain: text(), // String
    postId: text().notNull(), // String
    clientPortalId: text().notNull(), // String
    userId: text().notNull(), // String
    language: text().notNull(), // String
    requestId: text().notNull(), // String
    channelId: text().notNull(), // String
    channelName: text().notNull(), // String
    caption: text().notNull(), // String
    media: text().array(), // [String]
    fingerprint: text().notNull(), // String
    state: text(), // String
    remotePostId: text(), // String
    url: text(), // String
    message: text(), // String
    nextCheck: timestamp({ withTimezone: true }), // Date
    leaseUntil: timestamp({ withTimezone: true }), // Date
    attempts: doublePrecision(), // Number
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('content_cms_postiz_deliveries_org_idx').on(t.orgId)],
);

/** From `content_cms` (content_api/src/modules/cms/db/definitions/cms.ts:17). */
export const contentCms = table(
  'cms',
  {
    // The Mongo `_id`, kept as text so references survive the import.
    id: text().primaryKey(),
    orgId: text().notNull(),
    name: text().notNull(), // String
    description: text().notNull(), // String
    clientPortalId: text().notNull(), // String
    content: text().notNull(), // String
    domain: text(), // String
    publicUrl: text(), // String
    metaTitle: text(), // String
    metaDescription: text(), // String
    metaKeywords: text().array(), // [String]
    metaImage: jsonb(), // attachmentSchema
    googleTrackingId: text(), // String
    googleTagManagerId: text(), // String
    customScripts: text().array(), // [String]
    defaultPostStatus: text(), // String
    allowComments: boolean(), // Boolean
    siteLogo: jsonb(), // attachmentSchema
    favicon: jsonb(), // attachmentSchema
    language: text(), // String
    languages: text().array(), // [String]
    postUrlField: text(), // String
    postUrlPrefix: text(), // String
    accessPolicy: text(), // String
    assignedMemberIds: text().array(), // [String]
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('content_cms_org_idx').on(t.orgId)],
);

/** From `cms_posts` (content_api/src/modules/cms/db/definitions/posts.ts:14). */
export const contentCmsPosts = table(
  'cms_posts',
  {
    // The Mongo `_id`, kept as text so references survive the import.
    id: text().primaryKey(),
    orgId: text().notNull(),
    clientPortalId: text().notNull(), // String
    webId: text(), // String
    count: doublePrecision(), // Number
    title: text().notNull(), // String
    type: text().notNull(), // String
    slug: text().notNull(), // String
    content: text(), // String
    excerpt: text(), // String
    categoryIds: text().array(), // [String]
    status: text(), // String
    tagIds: text().array(), // [String]
    authorKind: text(), // String
    authorId: text(), // String
    viewCount: doublePrecision(), // Number
    publishedDate: timestamp({ withTimezone: true }), // Date
    featured: boolean(), // Boolean
    featuredDate: timestamp({ withTimezone: true }), // Date
    scheduledDate: timestamp({ withTimezone: true }), // Date
    autoArchiveDate: timestamp({ withTimezone: true }), // Date
    seoTitle: text(), // String
    seoDescription: text(), // String
    reactions: text().array(), // [String]
    reactionCounts: jsonb(), // Mixed
    thumbnail: jsonb(), // attachmentSchema
    images: jsonb(), // [attachmentSchema]
    video: jsonb(), // attachmentSchema
    audio: jsonb(), // attachmentSchema
    documents: jsonb(), // [attachmentSchema]
    attachments: jsonb(), // [attachmentSchema]
    pdfAttachment: jsonb(), // Object
    videoUrl: text(), // String
    customFieldsData: jsonb(), // [customFieldSchema]
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('content_cms_posts_org_idx').on(t.orgId)],
);

/** From `cms_post_views` (content_api/src/modules/cms/db/definitions/postViews.ts:8). */
export const contentCmsPostViews = table(
  'cms_post_views',
  {
    // The Mongo `_id`, kept as text so references survive the import.
    id: text().primaryKey(),
    orgId: text().notNull(),
    postId: text().notNull(), // String
    clientPortalId: text().notNull(), // String
    viewedAt: timestamp({ withTimezone: true }).notNull(), // Date
    count: doublePrecision(), // Number
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('content_cms_post_views_org_idx').on(t.orgId)],
);

/** From `cms_translations` (content_api/src/modules/cms/db/definitions/translations.ts:6). */
export const contentCmsTranslations = table(
  'cms_translations',
  {
    // The Mongo `_id`, kept as text so references survive the import.
    id: text().primaryKey(),
    orgId: text().notNull(),
    objectId: text().notNull(), // String
    language: text().notNull(), // String
    title: text(), // String
    content: text(), // String
    excerpt: text(), // String
    customFieldsData: jsonb(), // [customFieldSchema]
    type: text().notNull(), // String
  },
  (t) => [index('content_cms_translations_org_idx').on(t.orgId)],
);

/** From `cms_custom_post_types` (content_api/src/modules/cms/db/definitions/customPostType.ts:8). */
export const contentCmsCustomPostTypes = table(
  'cms_custom_post_types',
  {
    // The Mongo `_id`, kept as text so references survive the import.
    id: text().primaryKey(),
    orgId: text().notNull(),
    clientPortalId: text().notNull(), // String
    label: text().notNull(), // String
    name: text(), // String
    pluralLabel: text().notNull(), // String
    code: text().notNull(), // String
    isActive: boolean(), // Boolean
    description: text(), // String
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('content_cms_custom_post_types_org_idx').on(t.orgId)],
);

/** From `cms_custom_field_groups` (content_api/src/modules/cms/db/definitions/customPostType.ts:35). */
export const contentCmsCustomFieldGroups = table(
  'cms_custom_field_groups',
  {
    // The Mongo `_id`, kept as text so references survive the import.
    id: text().primaryKey(),
    orgId: text().notNull(),
    clientPortalId: text().notNull(), // String
    label: text().notNull(), // String
    code: text(), // String
    parentId: text(), // String
    order: doublePrecision(), // Number
    customPostTypeIds: text().array(), // [String]
    enabledPageIds: text().array(), // [String]
    enabledCategoryIds: text().array(), // [String]
    enabledPostIds: text().array(), // [String]
    type: text().notNull(), // String
    fields: jsonb(), // [fieldSchema]
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('content_cms_custom_field_groups_org_idx').on(t.orgId)],
);

/** From `cms_categories` (content_api/src/modules/cms/db/definitions/posts.ts:78). */
export const contentCmsCategories = table(
  'cms_categories',
  {
    // The Mongo `_id`, kept as text so references survive the import.
    id: text().primaryKey(),
    orgId: text().notNull(),
    clientPortalId: text().notNull(), // String
    name: text().notNull(), // String
    slug: text().notNull(), // String
    description: text(), // String
    parentId: text(), // String
    status: text(), // String
    customFieldsData: jsonb(), // [customFieldSchema]
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('content_cms_categories_org_idx').on(t.orgId)],
);

/** From `cms_tags` (content_api/src/modules/cms/db/definitions/posts.ts:97). */
export const contentCmsTags = table(
  'cms_tags',
  {
    // The Mongo `_id`, kept as text so references survive the import.
    id: text().primaryKey(),
    orgId: text().notNull(),
    clientPortalId: text().notNull(), // String
    name: text().notNull(), // String
    slug: text().notNull(), // String
    createdUserId: text(), // String
    colorCode: text(), // String
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('content_cms_tags_org_idx').on(t.orgId)],
);

/** From `cms_menu_items` (content_api/src/modules/cms/db/definitions/cms.ts:51). */
export const contentCmsMenuItems = table(
  'cms_menu_items',
  {
    // The Mongo `_id`, kept as text so references survive the import.
    id: text().primaryKey(),
    orgId: text().notNull(),
    clientPortalId: text().notNull(), // String
    webId: text(), // String
    label: text().notNull(), // String
    contentType: text(), // String
    contentTypeId: text(), // String
    type: text(), // String
    linkType: text(), // String
    kind: text().notNull(), // String
    icon: text(), // String
    url: text(), // String
    parentId: text(), // String
    order: doublePrecision().notNull(), // Number
    openInNewTab: boolean(), // Boolean
    target: text(), // String
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('content_cms_menu_items_org_idx').on(t.orgId)],
);

/** From `cms_pages` (content_api/src/modules/cms/db/definitions/cms.ts:72). */
export const contentCmsPages = table(
  'cms_pages',
  {
    // The Mongo `_id`, kept as text so references survive the import.
    id: text().primaryKey(),
    orgId: text().notNull(),
    clientPortalId: text().notNull(), // String
    parentId: text(), // String
    name: text().notNull(), // String
    description: text(), // String
    content: text(), // String
    slug: text().notNull(), // String
    layout: text().notNull(), // String
    status: text(), // String
    createdUserId: text(), // String
    coverImage: text(), // String
    thumbnail: jsonb(), // attachmentSchema
    pageImages: jsonb(), // [attachmentSchema]
    video: jsonb(), // attachmentSchema
    audio: jsonb(), // attachmentSchema
    documents: jsonb(), // [attachmentSchema]
    attachments: jsonb(), // [attachmentSchema]
    pdfAttachment: jsonb(), // Object
    videoUrl: text(), // String
    customFieldsData: jsonb(), // [customFieldSchema]
    pageItems: text().array(), // [String]
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('content_cms_pages_org_idx').on(t.orgId)],
);
