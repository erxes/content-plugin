# Migrating content to the new core

From erxes/erxes `HEAD` (f83fdc6069), `content_api` and `content_ui`.
142 items, 10 of them gaps. Follow `.agents/skills/plugin-migrate`: one module at a time,
tick an item once it works on the new core and its old bugs and workarounds are gone, and tick a gap once filed, ending its line with `(filed <issue url>)`.

The old UI imports 19 symbols from `ui-modules` in 34 files; the host has no `ui-modules`, so each page rebuilds them from `erxes-ui`. Its old-to-new component table is `packages/ui/MIGRATION.md` in erxes (branch `postgre`).
GraphQL types (71) are listed in `migration/inventory.json` for reference; procedures replace them.

## Plugin-wide

### Pages

- [x] `/content/cms/:websiteId/categories` (Categories) `content_ui/src/modules/cms/Main.tsx:125`
- [x] `/content/cms/:websiteId/tags` (Tags) `content_ui/src/modules/cms/Main.tsx:126`
- [x] `/content/cms/:websiteId/pages` (Pages) `content_ui/src/modules/cms/Main.tsx:127`
- [x] `/content/cms/:websiteId/menus` (Menus) `content_ui/src/modules/cms/Main.tsx:133`
- [x] `/content/cms/:websiteId/custom-types` (CustomTypes) `content_ui/src/modules/cms/Main.tsx:134`
- [x] `/content/cms/:websiteId/custom-fields` (CustomFields) `content_ui/src/modules/cms/Main.tsx:135`
- [x] `/content/cms/:websiteId/cmssettings` (Settings) `content_ui/src/modules/cms/Main.tsx:136`
- [ ] `/content/cms/:websiteId/records/:recordType/:recordId` (RecordDetail) `content_ui/src/modules/cms/Main.tsx:137`
- [ ] `/content/records/:recordType/:recordId` (RecordDetail) `content_ui/src/modules/cms/Main.tsx:142`

### Workers and crons

- [ ] `content_api/src/modules/cms/postiz/worker.ts` (path) → plugin-owned: a job in the API process
- [x] `content_api/src/worker/index.ts` (createMQWorkerWithListeners, path, upsertJobScheduler) → plugin-owned: a job in the API process
- [x] `content_api/src/worker/scheduledPosts.ts` (path) → plugin-owned: a job in the API process

### Registrations

- [ ] permission `cmsPostsSharePostiz` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:65`
- [x] permission `cmsPostsRead` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:71`
- [x] permission `cmsPostsCreatePublished` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:77`
- [x] permission `cmsPostsCreateReview` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:82`
- [x] permission `cmsPostsUpdate` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:87`
- [x] permission `cmsPostsApprove` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:92`
- [x] permission `cmsPostsRemove` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:97`
- [x] permission `cmsPermissionsManage` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:102`
- [x] permission `cmsLanguageAll` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:107`
- [x] permission `cmsLanguageMn` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:113`
- [x] permission `cmsLanguageEn` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:119`
- [ ] default role `content:cms-journalist-1` → **gap**: core roles are its own; a plugin cannot ship a role with grants `content_api/src/meta/permissions.ts:130`
- [ ] default role `content:cms-journalist-2` → **gap**: core roles are its own; a plugin cannot ship a role with grants `content_api/src/meta/permissions.ts:143`
- [ ] default role `content:cms-editor` → **gap**: core roles are its own; a plugin cannot ship a role with grants `content_api/src/meta/permissions.ts:156`
- [ ] default role `content:cms-admin` → **gap**: core roles are its own; a plugin cannot ship a role with grants `content_api/src/meta/permissions.ts:169`
- [ ] default role `content:viewer` → **gap**: core roles are its own; a plugin cannot ship a role with grants `content_api/src/meta/permissions.ts:188`

### Environment

- [x] `JWT_TOKEN_SECRET` → api/src/config.ts `content_api/src/modules/cms/postiz/worker.ts:175`

## app

### Pages

- [x] `/content/cms/:websiteId/posts` (PostsWrapper) `content_ui/src/modules/cms/Main.tsx:119`
- [x] `/content/cms/:websiteId/posts/add` (PostsAddWrapper) `content_ui/src/modules/cms/Main.tsx:120`
- [x] `/content/cms/:websiteId/posts/detail/:postId` (PostsDetailWrapper) `content_ui/src/modules/cms/Main.tsx:121`
- [x] `/content/cms/:websiteId/pages/detail` (PagesDetailWrapper) `content_ui/src/modules/cms/Main.tsx:128`
- [x] `/content/cms/:websiteId/pages/detail/:pageId` (PagesDetailWrapper) `content_ui/src/modules/cms/Main.tsx:129`

## cms

### Tables

- [ ] `content_cms_postiz_deliveries` from collection `cms_postiz_deliveries` (19 fields, draft `contentCmsPostizDeliveries` in migration/schema-draft.ts) `content_api/src/modules/cms/postiz/model.ts:25`
- [x] `content_cms` from collection `content_cms` (23 fields, draft `contentCms` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/cms.ts:17`
- [x] `content_cms_posts` from collection `cms_posts` (33 fields, draft `contentCmsPosts` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/posts.ts:14`
- [x] `content_cms_post_views` from collection `cms_post_views` (5 fields, draft `contentCmsPostViews` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/postViews.ts:8`
- [x] `content_cms_translations` from collection `cms_translations` (8 fields, draft `contentCmsTranslations` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/translations.ts:6`
- [x] `content_cms_custom_post_types` from collection `cms_custom_post_types` (8 fields, draft `contentCmsCustomPostTypes` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/customPostType.ts:8`
- [x] `content_cms_custom_field_groups` from collection `cms_custom_field_groups` (12 fields, draft `contentCmsCustomFieldGroups` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/customPostType.ts:35`
- [x] `content_cms_categories` from collection `cms_categories` (8 fields, draft `contentCmsCategories` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/posts.ts:78`
- [x] `content_cms_tags` from collection `cms_tags` (6 fields, draft `contentCmsTags` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/posts.ts:97`
- [x] `content_cms_menu_items` from collection `cms_menu_items` (15 fields, draft `contentCmsMenuItems` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/cms.ts:51`
- [x] `content_cms_pages` from collection `cms_pages` (21 fields, draft `contentCmsPages` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/cms.ts:72`

### Procedures

- [x] query `cmsCategories` → procedure `cms.cmsCategories` (returns `PostCategoryListResponse`) `content_api/src/modules/cms/graphql/schemas/category.ts:50`
- [x] query `cmsCategory` → procedure `cms.cmsCategory` (returns `PostCategory`) `content_api/src/modules/cms/graphql/schemas/category.ts:50`
- [x] query `cpCategories` → procedure `cms.cpCategories` (returns `PostCategoryListResponse`) `content_api/src/modules/cms/graphql/schemas/category.ts:50`
- [x] query `cpCmsCategoryDetail` → procedure `cms.cpCmsCategoryDetail` (returns `PostCategory`) `content_api/src/modules/cms/graphql/schemas/category.ts:50`
- [x] mutation `cmsCategoriesAdd` → procedure `cms.cmsCategoriesAdd` (returns `PostCategory`) `content_api/src/modules/cms/graphql/schemas/category.ts:58`
- [x] mutation `cmsCategoriesEdit` → procedure `cms.cmsCategoriesEdit` (returns `PostCategory`) `content_api/src/modules/cms/graphql/schemas/category.ts:58`
- [x] mutation `cmsCategoriesRemove` → procedure `cms.cmsCategoriesRemove` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/category.ts:58`
- [x] mutation `cmsCategoriesToggleStatus` → procedure `cms.cmsCategoriesToggleStatus` (returns `PostCategory`) `content_api/src/modules/cms/graphql/schemas/category.ts:58`
- [x] mutation `cpCmsCategoriesAdd` → procedure `cms.cpCmsCategoriesAdd` (returns `PostCategory`) `content_api/src/modules/cms/graphql/schemas/category.ts:58`
- [x] query `contentCMSList` → procedure `cms.contentCMSList` (returns `[ContentCMS]`) `content_api/src/modules/cms/graphql/schemas/cms.ts:61`
- [x] query `contentCMS` → procedure `cms.contentCMS` (returns `ContentCMS`) `content_api/src/modules/cms/graphql/schemas/cms.ts:61`
- [x] mutation `contentCreateCMS` → procedure `cms.contentCreateCMS` (returns `ContentCMS`) `content_api/src/modules/cms/graphql/schemas/cms.ts:66`
- [ ] mutation `cpContentCreateCMS` → procedure `cms.cpContentCreateCMS` (returns `ContentCMS`) `content_api/src/modules/cms/graphql/schemas/cms.ts:66`
- [x] mutation `contentUpdateCMS` → procedure `cms.contentUpdateCMS` (returns `ContentCMS`) `content_api/src/modules/cms/graphql/schemas/cms.ts:66`
- [x] mutation `contentDeleteCMS` → procedure `cms.contentDeleteCMS` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/cms.ts:66`
- [x] query `cmsCustomPostTypeList` → procedure `cms.cmsCustomPostTypeList` (returns `CustomPostTypeResponse`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:73`
- [x] query `cmsCustomPostTypes` → procedure `cms.cmsCustomPostTypes` (returns `[CustomPostType]`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:73`
- [x] query `cmsCustomPostType` → procedure `cms.cmsCustomPostType` (returns `CustomPostType`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:73`
- [x] query `cmsCustomFieldGroupList` → procedure `cms.cmsCustomFieldGroupList` (returns `CustomFieldGroupResponse`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:73`
- [x] query `cmsCustomFieldGroups` → procedure `cms.cmsCustomFieldGroups` (returns `[CustomFieldGroup]`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:73`
- [x] query `cmsCustomFieldGroup` → procedure `cms.cmsCustomFieldGroup` (returns `CustomFieldGroup`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:73`
- [x] query `cpCustomPostTypes` → procedure `cms.cpCustomPostTypes` (returns `[CustomPostType]`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:73`
- [x] query `cpCustomFieldGroups` → procedure `cms.cpCustomFieldGroups` (returns `[CustomFieldGroup]`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:73`
- [x] mutation `cmsCustomPostTypesAdd` → procedure `cms.cmsCustomPostTypesAdd` (returns `CustomPostType`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:86`
- [x] mutation `cpCmsCustomPostTypesAdd` → procedure `cms.cpCmsCustomPostTypesAdd` (returns `CustomPostType`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:86`
- [x] mutation `cmsCustomPostTypesEdit` → procedure `cms.cmsCustomPostTypesEdit` (returns `CustomPostType`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:86`
- [x] mutation `cmsCustomPostTypesRemove` → procedure `cms.cmsCustomPostTypesRemove` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:86`
- [x] mutation `cmsCustomFieldGroupsAdd` → procedure `cms.cmsCustomFieldGroupsAdd` (returns `CustomFieldGroup`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:86`
- [x] mutation `cpCmsCustomFieldGroupsAdd` → procedure `cms.cpCmsCustomFieldGroupsAdd` (returns `CustomFieldGroup`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:86`
- [x] mutation `cmsCustomFieldGroupsEdit` → procedure `cms.cmsCustomFieldGroupsEdit` (returns `CustomFieldGroup`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:86`
- [x] mutation `cmsCustomFieldGroupsRemove` → procedure `cms.cmsCustomFieldGroupsRemove` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:86`
- [x] query `cmsMenus` → procedure `cms.cmsMenus` (returns `[MenuItem]`) `content_api/src/modules/cms/graphql/schemas/menu.ts:68`
- [x] query `cmsMenuList` → procedure `cms.cmsMenuList` (returns `[MenuItem]`) `content_api/src/modules/cms/graphql/schemas/menu.ts:68`
- [x] query `cmsMenu` → procedure `cms.cmsMenu` (returns `MenuItem`) `content_api/src/modules/cms/graphql/schemas/menu.ts:68`
- [x] query `cpMenus` → procedure `cms.cpMenus` (returns `[MenuItem]`) `content_api/src/modules/cms/graphql/schemas/menu.ts:68`
- [x] query `cpCmsMenuList` → procedure `cms.cpCmsMenuList` (returns `[MenuItem]`) `content_api/src/modules/cms/graphql/schemas/menu.ts:68`
- [x] mutation `cmsAddMenu` → procedure `cms.cmsAddMenu` (returns `MenuItem`) `content_api/src/modules/cms/graphql/schemas/menu.ts:77`
- [x] mutation `cmsEditMenu` → procedure `cms.cmsEditMenu` (returns `MenuItem`) `content_api/src/modules/cms/graphql/schemas/menu.ts:77`
- [x] mutation `cmsRemoveMenu` → procedure `cms.cmsRemoveMenu` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/menu.ts:77`
- [x] mutation `cpCmsAddMenu` → procedure `cms.cpCmsAddMenu` (returns `MenuItem`) `content_api/src/modules/cms/graphql/schemas/menu.ts:77`
- [x] mutation `cpCmsEditMenu` → procedure `cms.cpCmsEditMenu` (returns `MenuItem`) `content_api/src/modules/cms/graphql/schemas/menu.ts:77`
- [x] mutation `cpCmsRemoveMenu` → procedure `cms.cpCmsRemoveMenu` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/menu.ts:77`
- [x] query `cmsPage` → procedure `cms.cmsPage` (returns `Page`) `content_api/src/modules/cms/graphql/schemas/page.ts:87`
- [x] query `cmsPages` → procedure `cms.cmsPages` (returns `[Page]`) `content_api/src/modules/cms/graphql/schemas/page.ts:87`
- [x] query `cmsPageList` → procedure `cms.cmsPageList` (returns `PageList`) `content_api/src/modules/cms/graphql/schemas/page.ts:87`
- [x] query `cpPages` → procedure `cms.cpPages` (returns `[Page]`) `content_api/src/modules/cms/graphql/schemas/page.ts:87`
- [x] query `cpPageList` → procedure `cms.cpPageList` (returns `PageList`) `content_api/src/modules/cms/graphql/schemas/page.ts:87`
- [x] query `cpCmsPageDetail` → procedure `cms.cpCmsPageDetail` (returns `Page`) `content_api/src/modules/cms/graphql/schemas/page.ts:87`
- [x] mutation `cmsPagesAdd` → procedure `cms.cmsPagesAdd` (returns `Page`) `content_api/src/modules/cms/graphql/schemas/page.ts:97`
- [x] mutation `cmsPagesEdit` → procedure `cms.cmsPagesEdit` (returns `Page`) `content_api/src/modules/cms/graphql/schemas/page.ts:97`
- [x] mutation `cmsPagesRemove` → procedure `cms.cmsPagesRemove` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/page.ts:97`
- [x] mutation `cpCmsPagesAdd` → procedure `cms.cpCmsPagesAdd` (returns `Page`) `content_api/src/modules/cms/graphql/schemas/page.ts:97`
- [x] query `cmsPost` → procedure `cms.cmsPost` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [x] query `cmsPosts` → procedure `cms.cmsPosts` (returns `[Post]`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [x] query `cmsPostList` → procedure `cms.cmsPostList` (returns `PostList`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [x] query `cmsMostViewedPosts` → procedure `cms.cmsMostViewedPosts` (returns `[Post]`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [x] query `cmsTranslations` → procedure `cms.cmsTranslations` (returns `[Translation]`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [x] query `cpPosts` → procedure `cms.cpPosts` (returns `[Post]`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [x] query `cpPostList` → procedure `cms.cpPostList` (returns `PostList`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [x] query `cpPost` → procedure `cms.cpPost` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [x] query `cpPostListWithPagination` → procedure `cms.cpPostListWithPagination` (returns `PostListPagination`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [x] query `cpMostViewedPosts` → procedure `cms.cpMostViewedPosts` (returns `[Post]`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [x] mutation `cmsPostsAdd` → procedure `cms.cmsPostsAdd` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [x] mutation `cmsPostsEdit` → procedure `cms.cmsPostsEdit` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [x] mutation `cmsPostsRemove` → procedure `cms.cmsPostsRemove` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [x] mutation `cmsPostsRemoveMany` → procedure `cms.cmsPostsRemoveMany` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [x] mutation `cmsPostsChangeStatus` → procedure `cms.cmsPostsChangeStatus` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [x] mutation `cmsPostsDuplicate` → procedure `cms.cmsPostsDuplicate` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [x] mutation `cmsPostsToggleFeatured` → procedure `cms.cmsPostsToggleFeatured` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [x] mutation `cmsPostsSendNotification` → none: a post that first goes live goes to its website's and categories' followers by itself (job `posts.notify-subscribers`) (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [x] mutation `cpPostsIncrementViewCount` → procedure `cms.cpPostsIncrementViewCount` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [x] mutation `cpPostsReact` → procedure `cms.cpPostsReact` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [x] mutation `cpCmsPostsAdd` → procedure `cms.cpCmsPostsAdd` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [x] mutation `cmsAddTranslation` → procedure `cms.cmsAddTranslation` (returns `Translation`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [x] mutation `cmsEditTranslation` → procedure `cms.cmsEditTranslation` (returns `Translation`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [x] mutation `cmsDeleteTranslation` → procedure `cms.cmsDeleteTranslation` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [x] mutation `cpCmsAddTranslation` → procedure `cms.cpCmsAddTranslation` (returns `Translation`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [x] query `cmsTags` → procedure `cms.cmsTags` (returns `PostTagList`) `content_api/src/modules/cms/graphql/schemas/tag.ts:43`
- [x] query `cmsTag` → procedure `cms.cmsTag` (returns `PostTag`) `content_api/src/modules/cms/graphql/schemas/tag.ts:43`
- [x] query `cpCmsTags` → procedure `cms.cpCmsTags` (returns `PostTagList`) `content_api/src/modules/cms/graphql/schemas/tag.ts:43`
- [x] mutation `cmsTagsAdd` → procedure `cms.cmsTagsAdd` (returns `PostTag`) `content_api/src/modules/cms/graphql/schemas/tag.ts:51`
- [x] mutation `cmsTagsEdit` → procedure `cms.cmsTagsEdit` (returns `PostTag`) `content_api/src/modules/cms/graphql/schemas/tag.ts:51`
- [x] mutation `cmsTagsRemove` → procedure `cms.cmsTagsRemove` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/tag.ts:51`
- [x] mutation `cpCmsTagsAdd` → procedure `cms.cpCmsTagsAdd` (returns `PostTag`) `content_api/src/modules/cms/graphql/schemas/tag.ts:51`

### Pages

- [x] `/content/cms` (CmsIndex) `content_ui/src/modules/cms/Main.tsx:117`

### Core calls

- [x] core `fields.find` → plugin-owned `content_fields` (core custom fields cover customers, companies and products) `content_api/src/modules/cms/graphql/customeResolvers/fieldGroup.ts:20`
- [ ] agent `postizCms.execute` → **gap**: plugins cannot call agent; listen to its events instead `content_api/src/modules/cms/postiz/bridge.ts:47`
- [ ] core `users.find` → contract `users.list` (member needs team.view; keep user ids on the server) `content_api/src/modules/cms/postiz/worker.ts:59`
- [ ] core `fields.findOne` → **gap**: not in migration/core-map.ts yet `content_api/src/modules/cms/utils/common.ts:47`
- [x] core `fields.find` → plugin-owned `content_fields` (core custom fields cover customers, companies and products) `content_api/src/modules/cms/utils/common.ts:90`
- [x] core `fields.find` → plugin-owned `content_fields` (core custom fields cover customers, companies and products) `content_api/src/modules/cms/utils/common.ts:123`
- [x] core `cpUsers.list` → plugin-owned `content_subscriptions`: who follows the website or a category, not every portal user `content_api/src/modules/cms/utils/notifications.ts:26`
- [x] core `cpNotifications.create` → contract `customerNotifications.create` (scope notifications:write) `content_api/src/modules/cms/utils/notifications.ts:71`
- [ ] core `permissionGroups.find` → **gap**: not in migration/core-map.ts yet `content_api/src/modules/cms/utils/permissions.ts:101`

### Events

- [x] `sendNotification` → "Send to subscribers" in the post's publish panel, with how many it reaches `content_ui/src/modules/cms/posts/hooks/useSendPostNotification.tsx:16`

## knowledgebase

### Pages

- [ ] `/content/` (KnowledgeBaseIndex) `content_ui/src/modules/app/components/app.tsx:21`
- [ ] `/content/knowledgebase` (KnowledgeBaseIndex) `content_ui/src/modules/app/components/app.tsx:22`
